---
date: '2025-06-29T09:00:00+05:30'
lastmod: '2026-12-15T13:11:12+05:30'
draft: false
title: 'Form State Handlers: One Place for Everything a Form Knows (#OF11)'
description: "A form is more than its text fields. This post builds a small state handler that knows what the user typed, which errors to show and when, and what the server said."
categories: ["Android","KMP"]
tags: ["Android", "Kotlin", "KMP", "Jetpack Compose", "Forms", "State", "Architecture"]
ShowToc: true
---

Forms go wrong in the same few ways. An error shows before the user has typed anything. An error stays after the user fixed it. A double tap sends the form twice. The server says "that email is taken" and the form shows a generic message at the top. A rotation loses what was typed, or worse, saves the password.

This post builds one small state handler that prevents these, and keeps the rules in one place that you can test without a screen. After reading, you can write a form whose logic is a plain class with a few functions, and whose screen only draws it.

A form handler sits at the other end of the screen from the [repository layer](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-9/) of Part 9 and the [ContentState handlers](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-10/) of Part 10: they are what the screen *reads*, this is what it *writes*. They meet in one place, a typed failure that can name a field: the `Cause.Refused` from [Part 7](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-7/).

> [!NOTE]
> This is a sketch to show the idea. The logic, in Kotlin, was compiled and tested outside Android. The Compose screen was not compiled. At the end I say exactly what I did and did not run.

**Use it** for any screen where the user types and sends. **Skip it** for a single search box. A `TextField` and a `String` are enough there.

## Before You Begin

- Parts 7 and 9: `Cause` and `Answer`.
- You know Kotlin, `StateFlow` and the basics of Compose. The handler is plain Kotlin and works in shared code. The Compose snippets are common Compose, and not compiled.
- You know what a `ViewModel` is. The Android guidance on [state holders](https://developer.android.com/topic/architecture/ui-layer/stateholders) says a state holder can be a `ViewModel` or a plain class, and that logic tied to the UI is usually a plain class. The handler below is a plain class, and a `ViewModel` owns it.

## What a form knows

A form holds more than the text in its fields. If you keep only the text, the rest ends up scattered across the screen, one flag at a time. Name each thing it knows:

| It knows | What it is | Why it is separate |
|---|---|---|
| **values** | What is in each field right now | The only thing the user changes directly |
| **errors** | Every rule that fails right now | Computed from the values, never typed in |
| **touched** | Fields the user has been in and left | So an untouched field stays quiet |
| **attempted** | The user pressed submit | After that, every error is shown |
| **fromServer** | What the server refused, by field | Stays until that field is edited |
| **submit** | Idle, Sending, Done or Failed | One place to stop a double send |

Errors and the errors you *show* are different things. A field the user has not visited is invalid, and showing it red on the first frame is rude. That is the whole idea of `touched` and `attempted`.

## Rule 1: Validation is a pure function

Write the rules as a function: values in, messages out. No state, no screen, no coroutine. For a sign-up form:

```kotlin {title="SignUp.kt"}
enum class SignUp { Name, Email, Password, Confirm }

fun checkSignUp(v: Map<SignUp, String>): Map<SignUp, String> = buildMap {
    if (v.getValue(SignUp.Name).isBlank()) put(SignUp.Name, "Enter your name")
    if ('@' !in v.getValue(SignUp.Email)) put(SignUp.Email, "Enter a valid email")
    if (v.getValue(SignUp.Password).length < 8) put(SignUp.Password, "Use at least 8 characters")
    if (v.getValue(SignUp.Confirm) != v.getValue(SignUp.Password)) {
        put(SignUp.Confirm, "The passwords do not match")
    }
}
```

Messages are keyed by field, and a field with no entry is valid. Because it is a plain function, a test is one line per row, and the rules for "the passwords match" and "at least 8 characters" are visible in one place.

The email rule is small on purpose. The server decides what a valid address is, and its answer comes back through the same form (see below).

## Rule 2: Decide when an error is shown

This is the rule that most forms get wrong, so here it is as a table:

| The field is | And | The message shown is |
|---|---|---|
| valid | | none |
| invalid | not touched, no submit yet | none |
| invalid | touched | the rule's message |
| invalid | submit was pressed | the rule's message |
| refused by the server | | the server's message, until the field is edited |

## The state and the handler

The state is one immutable class. `shown(field)` implements the table above, and `firstProblem` says where focus should go, in form order.

```kotlin {title="FormState.kt"}
sealed interface Submit {
    data object Idle : Submit
    data object Sending : Submit
    data object Done : Submit
    data class Failed(val cause: Cause) : Submit      // not about one field: show above the form
}

data class FormState<F : Enum<F>>(
    val values: Map<F, String>,
    val errors: Map<F, String> = emptyMap(),          // every rule that fails right now
    val touched: Set<F> = emptySet(),                 // fields the user has been in and left
    val attempted: Boolean = false,                   // the user has pressed submit
    val fromServer: Map<F, String> = emptyMap(),      // refusals, until that field is edited
    val submit: Submit = Submit.Idle,
    val focusOn: F? = null,                           // focus this field, until the screen says it has
) {
    val sending get() = submit == Submit.Sending

    /** The message to show under a field, or null. */
    fun shown(field: F): String? =
        fromServer[field] ?: errors[field]?.takeIf { attempted || field in touched }

    /** Where focus should go after a failed submit: the first field, in form order. */
    val firstProblem: F? get() = (errors.keys + fromServer.keys).minByOrNull { it.ordinal }
}
```

The handler owns it. It is a plain class with a `StateFlow`, and four functions the screen calls: `change`, `leave`, `submit` and `focusHandled`.

```kotlin {title="FormHandler.kt"}
class FormHandler<F : Enum<F>>(
    initial: Map<F, String>,
    private val check: (Map<F, String>) -> Map<F, String>,   // pure: values in, messages out
    private val fieldOf: (String) -> F?,                     // the server's field name to ours
) {
    private val _state = MutableStateFlow(FormState(initial, errors = check(initial)))
    val state: StateFlow<FormState<F>> = _state.asStateFlow()

    fun change(field: F, value: String) = _state.update { s ->
        val values = s.values + (field to value)
        s.copy(
            values = values,
            errors = check(values),
            fromServer = s.fromServer - field,
            submit = if (s.submit is Submit.Failed) Submit.Idle else s.submit,
        )
    }

    fun leave(field: F) = _state.update { it.copy(touched = it.touched + field) }

    /** The screen calls this once it has moved focus. */
    fun focusHandled() = _state.update { it.copy(focusOn = null) }

    /** Call from the main thread. Does nothing while a send is running. */
    suspend fun submit(send: suspend (Map<F, String>) -> Answer<*>) {
        val before = _state.value
        if (before.sending) return
        if (before.errors.isNotEmpty()) {
            _state.update { it.copy(attempted = true, focusOn = it.firstProblem) }
            return
        }
        _state.update {
            it.copy(attempted = true, submit = Submit.Sending, fromServer = emptyMap())
        }
        val answer = try {
            send(before.values)
        } catch (e: CancellationException) {
            _state.update { it.copy(submit = Submit.Idle) }
            throw e
        }
        _state.update { s ->
            when (answer) {
                is Answer.Success -> s.copy(submit = Submit.Done)
                is Answer.Failure -> {
                    val cause = answer.cause
                    val named = (cause as? Cause.Refused)?.fields.orEmpty()
                        .mapNotNull { (name, message) -> fieldOf(name)?.let { it to message } }
                        .toMap()
                    if (named.isEmpty()) s.copy(submit = Submit.Failed(cause))
                    else s.copy(submit = Submit.Idle, fromServer = named)
                        .let { it.copy(focusOn = it.firstProblem) }
                }
            }
        }
    }
}
```

A few things worth reading in that code:

- **`change`** recomputes the errors from the values, and forgets the server's message for that field only. Editing the field is how the user answers it.
- **`submit` with errors** sends nothing. It sets `attempted`, so every message appears, and asks for focus on the first problem.
- **`submit` while sending** returns at once. This is the double-tap guard. It reads the state and then updates it, so call it from the main thread, as the UI does.
- **A cancelled submit** goes back to `Idle` and rethrows the cancellation. A form that stays on "Sending" forever after a screen change is a bug nobody sees until a user does.
- **A refusal** from the server is a failure whose cause names fields. Those that match a field go onto the field. If none match, the failure is general and goes to `submit`, to show above the form. The names come from `fieldOf`, so the server's names stay out of your screen.

The failure itself comes from the same `Answer` and `Cause` types as the [repository layer](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-9/): `Cause.Refused` carries a message per field. That is how a repository tells a form "this email is taken" without the form knowing anything about HTTP.

## Focus is state too

"Move focus to the first field with a problem" is something that *happens*, which makes it a poor fit for state. The Android guidance on [UI events](https://developer.android.com/topic/architecture/ui-layer/events) says that a ViewModel event should always result in a UI state update, and its pattern for a one-time message is a field in the state that the screen clears once it has shown it. That is what `focusOn` and `focusHandled` do. Without it, a naive "focus the first error" keyed on the error map would jump focus while the user is typing.

## In Compose

The screen draws what the state says and calls the handler. First the `ViewModel`, which owns the handler and decides what "send" means:

```kotlin {title="SignUpViewModel.kt (not compiled)"}
class SignUpViewModel(private val accounts: AccountsRepository) : ViewModel() {
    val form = FormHandler(
        initial = SignUp.entries.associateWith { "" },
        check = ::checkSignUp,
        fieldOf = { name -> SignUp.entries.firstOrNull { it.name.equals(name, ignoreCase = true) } },
    )

    fun submit() {
        viewModelScope.launch {
            form.submit { values ->
                accounts.register(
                    name = values.getValue(SignUp.Name),
                    email = values.getValue(SignUp.Email),
                    password = values.getValue(SignUp.Password),
                )   // returns an Answer
            }
        }
    }
}
```

The submit runs in `viewModelScope`, so a rotation does not cancel a send that is in flight. Now one field. Most of the care in a form screen sits in the little composable that wraps a field:

```kotlin {title="FormField.kt (not compiled)"}
@Composable
fun FormField(
    label: String,
    value: String,
    message: String?,
    onChange: (String) -> Unit,
    onLeave: () -> Unit,
    modifier: Modifier = Modifier,
    secret: Boolean = false,
) {
    var hadFocus by remember { mutableStateOf(false) }
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text(label) },
        isError = message != null,
        supportingText = { message?.let { Text(it) } },
        visualTransformation = if (secret) PasswordVisualTransformation() else VisualTransformation.None,
        modifier = modifier.onFocusChanged {
            if (it.isFocused) hadFocus = true
            else if (hadFocus) { hadFocus = false; onLeave() }
        },
    )
}
```

> [!WARNING]
> `onFocusChanged` is called once when the field first appears, with `isFocused = false`. If you call "touched" on every loss of focus, every field is touched before the user does anything, and the error table above never stays quiet. `hadFocus` makes `onLeave` fire only after a real visit.

Then the screen: collect the state, draw each field from it, and act on the focus request once.

```kotlin {title="SignUpScreen.kt (not compiled)"}
@Composable
fun SignUpScreen(viewModel: SignUpViewModel) {
    val form by viewModel.form.state.collectAsStateWithLifecycle()
    val focus = remember { SignUp.entries.associateWith { FocusRequester() } }

    form.focusOn?.let { field ->
        LaunchedEffect(field) {
            focus.getValue(field).requestFocus()
            viewModel.form.focusHandled()
        }
    }

    Column {
        SignUp.entries.forEach { field ->
            FormField(
                label = field.name,
                value = form.values.getValue(field),
                message = form.shown(field),
                onChange = { viewModel.form.change(field, it) },
                onLeave = { viewModel.form.leave(field) },
                secret = field == SignUp.Password || field == SignUp.Confirm,
                modifier = Modifier.focusRequester(focus.getValue(field)),
            )
        }
        (form.submit as? Submit.Failed)?.let { Text("Could not sign up. Try again.") }
        Button(onClick = viewModel::submit, enabled = !form.sending) { Text("Create account") }
    }
}
```

`collectAsStateWithLifecycle` is in the `androidx.lifecycle.compose` package. The lifecycle release notes list it in the `lifecycle-runtime-compose` artifact. Real labels come from string resources, and a general failure message should say what to do for the specific `Cause`. I left both out to keep the sketch short.

### If you use `TextFieldState`

The Android [text field page](https://developer.android.com/develop/ui/compose/text/user-input) says that starting in Compose 1.13, value-based `BasicTextField`, Material 2 `TextField` and `VisualTransformation` are deprecated in favour of `TextFieldState`-based fields. It does not say the Material 3 value-based fields are deprecated, and the page's own examples use `state =`. The handler does not care. It keeps plain strings, and you copy the text into it:

```kotlin {title="With TextFieldState (not on that page, not compiled)"}
val email = rememberTextFieldState()
LaunchedEffect(email) {
    snapshotFlow { email.text.toString() }.collect { viewModel.form.change(SignUp.Email, it) }
}
```

I did not find this adapter in the docs, and I did not compile it. Test it before you use it, in particular what it does for the first emission and for a value restored after a rotation.

## What survives a rotation, and what should not

The `ViewModel` survives a configuration change, so the handler, and everything typed, survives a rotation without any work. The Android [state saving page](https://developer.android.com/develop/ui/compose/state-saving) covers the harder case, the system stopping the process: `SavedStateHandle` is the tool, it stores into a `Bundle`, so keep only simple state, and it says losing a text field's content when the user themselves ends the app is generally reasonable.

My rule, not the docs': keep the typed text across rotation, and never persist a secret.

| What | Rotation | The system stops the process |
|---|---|---|
| Name, email | Kept, in the handler | Optional: save in `SavedStateHandle` |
| Password | Kept, in the handler | Not saved: the user types it again |
| `touched`, `attempted` | Kept | Not saved: they are cheap to recreate |
| A send in flight | Kept, `viewModelScope` | Lost: the user presses submit again |

## What a form handler should guarantee

Each line is a test you can write without a screen:

- [ ] A field the user has not visited shows no message.
- [ ] After submit with errors, nothing is sent and every message shows.
- [ ] A second submit while sending is ignored.
- [ ] A cancelled submit does not leave the form on "Sending".
- [ ] A refusal from the server shows on its field, and editing that field clears it.
- [ ] A refusal that matches no field shows on the form, not nowhere.
- [ ] A failure that is not about a field does not wipe what the user typed.
- [ ] Focus goes to the first problem once, and not again while the user types.

## What this sketch leaves out

- **Checks that need the server**, such as "is this username free". They are asynchronous, so the handler needs a way to hold "checking" per field.
- **Typed fields.** Everything here is a `String`. A date, a checkbox or a number field wants its own value type.
- **Multi-step forms** and forms made of a list of rows.
- **Saving a draft.** The table above covers rotation only.

## What I ran, and what I did not

- **Ran, before a later change:** the `SignUp`, `FormState` and `FormHandler` blocks passed 45 checks (shared with Parts 9 and 10) in an earlier run: a field quiet until touched, submit with errors, a second submit while sending, a cancelled submit, a server refusal landing on its field, editing clearing it, a general failure, and focus asked for once. Since then `Cause` moved to Part 7 and gained a default for `Refused`. I compiled the current blocks and did not rerun the checks.
- **Did not run:** the three Compose blocks, in an app or in a preview. The Material 3 parameters `isError` and `supportingText` are the ones I could not confirm on the Android pages I read.
- **Checked on Android's pages:** that a state holder can be a plain class or a `ViewModel`, the UI events guidance, the state-saving guidance, the Compose 1.13 text field deprecation wording, and the artifact for `collectAsStateWithLifecycle`.

## Where to go next

- [Part 9: a repository layer that works for most apps](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-9/): where `Answer` comes from, and [Part 7](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-7/) for `Cause`.
- [Part 10: ContentState handlers](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-10/): the reading side of a screen.
- [The Kepty spec](https://qref.eknath.dev/specs/kepty/): section 3.6 on why input checks stay out of the data layer, and what it does for a server that refuses a write.

🔖 [Previous Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-10/)

🔖 [Next Article in this Series]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-12/" >}})
