---
date: '2026-12-16T06:17:33+05:30'
draft: false
title: "Dynamic Widgets on Android and iOS, Inspired by Claude"
description: "Claude can now build phone widgets from a prompt. Here is how an app can turn a sentence into a native widget without an app update: a script, a tree of nodes, and a small renderer on each platform. It works without AI too."
tags: ["Android","iOS","KMP","Glance","WidgetKit","JavaScript","AI"]
categories: ["AI/ML","Android"]
ShowToc: true
---

On 14 December 2026 Claude got a new trick: you [describe a widget in a chat](https://claude.com/resources/articles/make-widgets), and it lands on your Home Screen. "Make me a water tracker widget", and there it is, with a button that works.

As an Android developer, that bothered me in a good way. A widget is native UI. It's compiled into the app, and the app was shipped before I typed my sentence. So how can an app show a widget that didn't exist when it was built?

The answer is a pattern worth knowing even if you never touch AI. The app doesn't download a widget. It downloads a **description** of one, and it already knows how to draw descriptions.

> [!NOTE]
> Anthropic hasn't published how Claude's widgets are drawn. What follows is how you could build the same thing with the tools Apple and Google give us. Near the end I point out where Claude's public behaviour matches it.

## The whole trip

{{< tool name="flow" title="From a sentence to a widget" loop="6>3" >}}
You write a prompt
The model writes a small script
The script runs and returns a tree of nodes
The app reads the tree
A native renderer draws each node
You tap or time passes
{{< /tool >}}

The model only takes part in the first two steps. After that the script is saved on the phone, and the app runs it again whenever the widget needs new content. Refreshing the widget doesn't need the model at all, unless the script asks for it.

Let's walk through it with the water tracker.

## Step 1: the model writes a script

The model doesn't write Kotlin or Swift, because neither can be compiled on the phone and added to the app. It writes JavaScript, using a few functions the app gives it:

```js {title="Provided by the app"}
const column = (...children) => ({ type: "column", children });
const text   = (text, props) => ({ type: "text", text, ...props });
const button = (text, action) => ({ type: "button", text, action });
```

```js {title="Written by the model"}
function render(state) {
  return column(
    text("Water", { bold: true }),
    text(`${state.glasses} of 8 glasses`),
    button("Add a glass", "add")
  );
}

const actions = {
  add: (state) => ({ ...state, glasses: state.glasses + 1 })
};
```

Look at what `column`, `text` and `button` do. They draw nothing. Each one returns a plain object. `render` takes the current state and returns a description, and if you've written Compose, that shape will feel familiar.

## Step 2: the script returns a tree

Run `render({ glasses: 3 })` and you get this:

{{< tool name="prettyjson" title="What the script returns" open="all" >}}
{"type":"column","children":[{"type":"text","text":"Water","bold":true},{"type":"text","text":"3 of 8 glasses"},{"type":"button","text":"Add a glass","action":"add"}]}
{{< /tool >}}

This is the **node tree**. Each node has a type, a few properties, and sometimes children. The same thing as a picture:

{{< tool name="tree" title="The same tree as boxes" style="boxes" >}}
column
  text: Water
  text: 3 of 8 glasses
  button: Add a glass
{{< /tool >}}

The tree is the most important part of the design. On one side is code nobody has reviewed, written by a model a minute ago. On the other side is your app. The only thing that crosses between them is data, and data can be checked, limited, stored and drawn safely.

## Step 3: something has to run the script

Both platforms have a supported way to run JavaScript without showing a web page.

**On iOS** it's [JavaScriptCore](https://developer.apple.com/documentation/javascriptcore), a system framework that evaluates JavaScript from Swift. You create a `JSContext`, load the script, and choose which native functions it can see.

**On Android** there's no JavaScriptCore. The Jetpack library [JavaScriptEngine](https://developer.android.com/develop/ui/views/layout/webapps/jsengine) does the job. It evaluates JavaScript in a separate process without creating a WebView, and it can run from a background service. The engine itself comes from the WebView installed on the phone, so it only works if that WebView supports it.

```kotlin {title="Run the script, get JSON back"}
suspend fun JavaScriptSandbox.run(script: String, call: String): String =
    createIsolate().use { isolate ->
        isolate.evaluateJavaScriptAsync(script).await()
        isolate.evaluateJavaScriptAsync(call).await()
    }

val json = sandbox.run(script, "JSON.stringify(render($stateJson))")
```

The result comes back as a string, which is why the call is wrapped in `JSON.stringify`. An isolate is a separate space for a script, so each widget can have its own and can't see another widget's variables.

## Step 4: the renderer draws it

Nothing in Android or iOS converts a node tree into UI for you. You write that part, and it's smaller than it sounds. First, the tree as a Kotlin class:

```kotlin {title="Node.kt"}
@Serializable
data class Node(
    val type: String,
    val text: String = "",
    val bold: Boolean = false,
    val action: String = "",
    val children: List<Node> = emptyList(),
)
```

Then one function that looks at the type, draws the matching view, and calls itself for the children. This one uses [Glance](https://developer.android.com/develop/ui/compose/glance), Android's Compose-style toolkit for widgets:

```kotlin {title="Android renderer"}
@Composable
fun Render(node: Node) {
    when (node.type) {
        "column" -> Column { node.children.forEach { Render(it) } }
        "row" -> Row { node.children.forEach { Render(it) } }
        "text" -> Text(
            text = node.text,
            style = TextStyle(
                fontWeight = if (node.bold) FontWeight.Bold else FontWeight.Normal
            ),
        )
        "button" -> Button(
            text = node.text,
            onClick = actionRunCallback<ScriptAction>(
                actionParametersOf(ActionName to node.action)
            ),
        )
        else -> {} // a type this version doesn't know
    }
}
```

The iOS one has the same shape:

```swift {title="iOS renderer"}
struct NodeView: View {
    let node: Node

    var body: some View {
        switch node.type {
        case "column":
            VStack(alignment: .leading) {
                ForEach(Array(node.children.enumerated()), id: \.offset) {
                    NodeView(node: $0.element)
                }
            }
        case "text":
            Text(node.text).bold(node.bold)
        case "button":
            Button(intent: ScriptIntent(action: node.action)) { Text(node.text) }
        default:
            EmptyView()
        }
    }
}
```

That's the trick. The app was compiled with a renderer for a handful of types, and any widget made of those types can be drawn, including ones nobody had thought of when the app shipped.

So is it really dynamic? Only partly. The arrangement is dynamic, but the pieces aren't. We design every component, and the model only decides which ones to use and in what order, like building with a box of Lego someone else picked.

That's also the limit. If the model wants a chart and the renderer has no chart, there's no chart until the next app update. One way around it is to draw that part as a bitmap and show it as an image.

## Step 5: a tap comes back

A widget isn't a small app that stays running. The Home Screen shows it from another process. On Android, Glance turns your composables into `RemoteViews` and sends them over. On iOS, the system archives your views and draws them later, and Apple says plainly that it [can't run your code while it draws](https://developer.apple.com/documentation/widgetkit/adding-interactivity-to-widgets-and-live-activities).

So a button can't hold a function. It holds a **name**, here `"add"`, and the name makes the round trip:

{{< tool name="sequence" title="Tapping Add a glass" >}}
You -> Home Screen: tap the button
Home Screen -> App: run action "add"
App -> Script: actions.add(state)
Script --> App: glasses is now 4
App -> App: save the state
App -> Script: render(state)
Script --> App: new node tree
App --> Home Screen: redraw the widget
{{< /tool >}}

On Android the name travels through an `ActionCallback`, and on iOS through an `AppIntent`. In both cases the app wakes up for a moment, does the work, and goes quiet again. The state has to be saved outside the script, because nothing in memory survives until the next tap.

## Why it refreshes every 15 to 60 minutes

Claude's widgets usually update every 15 to 60 minutes, and that isn't a number Anthropic picked out of the air. Apple gives each widget a daily budget. For one you look at often, that's [typically 40 to 70 refreshes a day](https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date), which Apple itself translates to one every 15 to 60 minutes. Android's own guidance is similar: up to once every 30 minutes with the built-in setting, or about every 15 with WorkManager.

A tap doesn't wait for that, and on iOS it doesn't use up the budget either. So this pattern is good for things you glance at or tap, and wrong for anything live, such as a cricket score ball by ball.

## The two platforms side by side

{{< tool name="compare" title="Same idea, different parts" >}}
Part | Android | iOS
Runs the script | JavaScriptEngine | JavaScriptCore
Draws the nodes | Glance | SwiftUI with WidgetKit
Sent to the Home Screen as | RemoteViews | Archived views
Handles a tap | ActionCallback | AppIntent
Schedules updates | WorkManager | Timeline and daily budget
{{< /tool >}}

If you work with Kotlin Multiplatform, you can probably see it already. The node classes, the parsing, the saved state and the rules about what's allowed are the same on both sides, so they belong in shared code. Only the script engine and the renderer are per platform.

{{< tool name="diagram" title="What a KMP version could share" direction="td" >}}
JavaScriptEngine -> Shared Kotlin: JSON
JavaScriptCore -> Shared Kotlin: JSON
Shared Kotlin -> Glance: nodes
Shared Kotlin -> SwiftUI: nodes
{{< /tool >}}

## You don't need AI for this

Here's the part I like most. The renderer has no idea who made the tree. A model can write it, and so can a person tapping around in your app.

So the same design gives you a **widget editor**. Take an expense app. Instead of shipping three fixed widgets and hoping one fits, let people build their own: pick "This month's total", add "Last 3 expenses", put an "Add expense" button below, and save.

{{< tool name="flow" title="The same idea without a model" >}}
The user picks components in an editor
The app saves the tree as JSON
The same renderer draws it on the Home Screen
{{< /tool >}}

The tree needs one small addition. A node has to name the data it shows, not hold a fixed text:

```json {title="A widget the user made"}
{
  "type": "column",
  "children": [
    { "type": "value", "source": "month_total" },
    { "type": "list", "source": "recent_expenses", "limit": 3 },
    { "type": "button", "text": "Add expense", "action": "add_expense" }
  ]
}
```

The app fills in `month_total` each time it draws the widget. There's no script to run, no model to pay for, and it works offline. There's also much less to worry about, because the user can only pick from sources and actions you wrote yourself.

And if you want AI later, it becomes one more way to fill in the same JSON. The user describes the widget, the model produces the tree, and the editor opens with it ready to adjust.

### I tried it in a real app

I built this part in [Dhanika](https://github.com/Eganathan/Dhanika-CMP), my small money app for Android, iOS and desktop. In Settings you pick what you want to see, such as what's left this month, your net worth or one of your accounts. You drag it into place, save, and add the widget to your Home Screen.

![Left: the widget editor, with Net worth being dragged above Safety net. Right: the finished widget on the Home Screen.](/img/posts/dhanika-widget-editor.webp)

The amounts in the picture are made up. Each component is written once in shared Kotlin:

```kotlin {title="A component, slightly simplified"}
component("net_worth", source = { netWorth }, group = "Numbers", height = 64) {
    text("Net worth", TextStyle.Label)
    text(it, TextStyle.Title)
}
```

The editor reads the group and the height, so it knows where to list the component and when the widget is full. What gets saved is even smaller than the JSON above, only names and settings:

```json {title="The saved widget"}
{
  "components": [
    { "name": "net_worth" },
    { "name": "account", "settings": { "id": "2" } }
  ],
  "version": 1
}
```

There's no AI in it yet, and no script. The widget works on Android, and the iOS one isn't finished. If you want to read the code, start with these:

- [`widgetkit`](https://github.com/Eganathan/Dhanika-CMP/tree/master/widgetkit) has the nodes, the saved layout and the Glance renderer.
- [`widgetkit-editor`](https://github.com/Eganathan/Dhanika-CMP/tree/master/widgetkit-editor) is the drag-and-drop screen.
- [`DhanikaWidgets.kt`](https://github.com/Eganathan/Dhanika-CMP/blob/master/shared/src/commonMain/kotlin/dev/eknath/dhanika/widget/DhanikaWidgets.kt) is where the app lists its components.

## Where Claude's widgets match

Seen this way, some details in Anthropic's help pages start to make sense:

- **Android needs System WebView 140 or later.** That would be odd for a purely native widget, but it fits if the script runs in JavaScriptEngine, which borrows its engine from the WebView.
- **A widget can ask you to update the Claude app, or the WebView.** You'd expect that when a script needs something the installed version doesn't have.
- **A widget waits until you tap "Allow".** The script can't reach your apps or a website by itself. It has to ask the app, and the app asks you.

They're clues and not proof, but they all point the same way.

## What can go wrong

You're running code that nobody reviewed, so the app around it has to be careful.

{{< tool name="failure-table" title="Plan for these from the start" >}}
Script | never finishes | The widget stops updating | Set a time limit and keep the last good tree
Script | returns something that is not a valid tree | Nothing to draw | Check it before saving and keep the last good tree
Node type | is unknown to this app version | Part of the widget is missing | Skip it and suggest an update
Network | the script wants any website | Data could leak | Allow only the sites the user approved
Action | deletes or sends something | It can't be undone | Ask for a second tap
{{< /tool >}}

On iOS there's also App Review. [Guideline 2.5.2](https://developer.apple.com/app-store/review/guidelines/) doesn't let an app download code that changes its features, while 4.7 makes room for JavaScript mini apps and plug-ins under extra rules. Read both before you build a product on this.

## If you want to build one

Start without AI, and even without JavaScript:

1. Write the JSON for one widget by hand and draw it with five types: column, row, text, image and button.
2. Make the button work, with saved state.
3. Add a simple editor, so the user can make the JSON. For many apps you can stop here.
4. Add the script engine if widgets need logic of their own.
5. Only then let a model write them. Give it your list of types and two or three good examples.

By step 3 you'll have understood most of it, and you'll have something worth shipping. The model gets the attention, but the part that makes it possible is that small list of node types and a `when` that knows how to draw them. That's the bit I've started building in Dhanika.
