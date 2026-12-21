---
title: "A Beginner's Guide to Your First Hour on a Linux VPS"
date: 2025-09-13T11:00:00+05:30
lastmod: 2026-12-21T22:00:00+05:30
draft: false
tags: ["vps", "nat-vps", "linux", "server", "beginner", "security", "ubuntu", "debian", "nginx", "ssl"]
categories: ["linux"]
---

> **Updated 2026-12-20:** This guide was revised after I bought a real
> **$18/year NAT VPS** (2 GB RAM) as a testing and learning box, pointed
> `vps.eknath.dev` at it, and worked through the setup myself. The original
> version assumed a classic VPS with its own IP address. That path is still
> here, but it is now clearly labelled **Classic VPS**, and the cheaper
> **NAT VPS** path — shared IP, forwarded ports, provider-handled HTTPS —
> is explained alongside it. Follow the labels for the kind of server you
> actually bought.

Congratulations on your new Virtual Private Server (VPS)! This is your own private space on the internet, a blank canvas ready for your projects. That freedom can also be a bit intimidating. What should you do first?

This guide is designed for the absolute beginner. We will walk through choosing a plan, the first essential steps to secure your server, getting a domain pointing at it, and proving the whole chain works — *before* you install anything personal like your real app or database. The first hour is about the floor, not the furniture.

## 0. Choosing a Provider and Plan

### Classic VPS vs NAT VPS

A **classic VPS** gives you your own public IPv4 address. Anything can connect to any port on your server, and you are responsible for everything: firewall, web server, HTTPS certificates, all of it. Providers like Hetzner, Vultr and DigitalOcean sell these from about $4–6/month.

A **NAT VPS** is the budget trick that makes $1/month and even $7–18/**year** servers possible. A dedicated IPv4 address is now one of the most expensive parts of a small server, so NAT providers share one public IPv4 between many customers and give you:

- **A block of forwarded ports** (often 20 TCP/UDP ports) on that shared IP. One of them is forwarded to your SSH port.
- **80/443 domain routing**: you register a domain in their panel, point DNS at their routing IP, and they forward web traffic for your domain to a port inside your server (commonly `3000`), with a free Let's Encrypt certificate handled for you — this is called **Auto-TLS**.
- **A routed IPv6 block** (often a `/80`), so you have plenty of IPv6 addresses even though IPv4 is shared.
- **No outbound mail ports**: ports 25/465/587 are blocked, and the shared IP's reputation is shared too. Never run a mail server on a NAT VPS. Use your web host, Cloudflare Email Routing, or a proper mail provider for email.
- Usually an **LXC container** rather than a full virtual machine (KVM). LXC shares the host's Linux kernel, so you cannot run a custom kernel or Windows, and some low-level things (certain firewall rules, Docker in some setups) may behave differently. For web apps, APIs, cron jobs and learning Linux, that is fine. KVM NAT plans exist too if you need your own kernel.

Typical NAT pricing at the time of writing: about **$1/month for 512 MB RAM**, **$7/year for 512 MB**, **$12/year for 1 GB**, and **$18/year for 2 GB**. Compare that with a cloud platform like Cloud Run, which is priced for spiky traffic — a small always-on personal backend with a database beside it can quietly become $20–50/month there. A tiny rented box is the old-style answer: rent a small room, not a hotel with a concierge.

The trade-off is honest: a tiny provider, a shared IP, no mail, and support that is mostly you. That is acceptable for a learning box and personal projects — as long as nothing precious lives *only* on that server. Keep your code and backups elsewhere (git, your laptop, another storage), and treat the box as replaceable.

### How much RAM do you need?

- **512 MB** — a VPN, a bot, a static site, learning SSH. Tight for anything with a database.
- **1 GB** — workable if you are disciplined: one small app (Node, Python, Go, or a tuned Kotlin/Ktor service), SQLite, no heavy extras. Docker works, but keep containers lean.
- **2 GB** — the comfortable learning size, and what I bought. Room for a JVM app, a small PostgreSQL, Docker, monitoring and mistakes. If the difference is $6/year, buy the headroom; you will spend your time learning Linux instead of fighting out-of-memory kills.

### Debian, Ubuntu, or Alpine?

Pick **Debian** for the host operating system.

- **Alpine** is tiny and wonderful *inside Docker images*, but it uses musl libc instead of glibc, and OpenRC instead of systemd. JVMs, native libraries and random binaries you download tend to assume glibc, and almost every tutorial assumes `apt` and systemd. On Alpine you would be learning Alpine's exceptions instead of Linux.
- **Ubuntu** is Debian with Canonical's opinions added: snaps, more background services, a heavier base. It is fine, but on a 1–2 GB box its extra overhead is memory you would rather give your app.
- **Debian** is lean, calm, and boring in the best way. A minimal install uses roughly **1–1.5 GB of disk** and about **80–150 MB of RAM** at idle — it will not "eat" your small server. Your services will be the real memory users, not the OS. And everything you learn (`apt`, systemd, `ufw`, `fail2ban`) transfers to Ubuntu and most other servers you will ever touch.

Use Alpine inside containers where small and immutable is the point; use Debian as the floor underneath.

## 1. Your First Login: The Root User

What your provider gives you depends on the kind of server:

- **Classic VPS:** an IP address (e.g. `123.45.67.89`) and a root password, or your SSH key installed.
- **NAT VPS:** no IP of your own. The panel shows a **shared IP** and a **forwarded SSH port**. SSH goes through that port; your domain (later) is only for web traffic on 80/443, not for SSH.

The `root` user is the super-administrator with unlimited power. It's powerful, but also risky to use for everyday tasks. We will use it briefly, then stop.

### Step 1: Connect to the Server

Classic VPS:

```bash
ssh root@YOUR_SERVER_IP
```

NAT VPS (use the shared IP and SSH port from your provider's panel):

```bash
ssh -p YOUR_SSH_PORT root@SHARED_IP
```

The first time, SSH will ask you to confirm the server's fingerprint. Type `yes`. If the panel shows a ready-made SSH command, copy that — it already has the right port.

### Step 2: Change the Root Password

If your provider gave you a temporary password, change it to something strong and unique. You will disable password login soon, but until then this password is a real door.

```bash
passwd
```

## 2. Set Up SSH Keys (Do This Before Anything Else)

Passwords can be guessed and brute-forced; SSH keys effectively cannot. This used to be a "next step" in this guide. It is now step one, because on a shared-IP NAT server your SSH port is visible to the whole internet, just like everyone else's.

### Step 1: Generate a Key on Your Own Computer

Run this on your laptop, **not** on the server. Check the prompt before you press Enter: if it says something like `root@your-server`, you are in the server's terminal. Open a new terminal window on your laptop instead.

```bash
ssh-keygen -t ed25519 -C "my laptop"
```

Accept the default location (`~/.ssh/id_ed25519`) and set a passphrase if you like. This creates two files on your laptop:

- `~/.ssh/id_ed25519`, the **private key**. It never leaves your laptop. Never share it, never copy it to the server.
- `~/.ssh/id_ed25519.pub`, the **public key**. This is the only part the server needs, and it is safe to share.

There is nothing to download: you make the key, and the server only ever receives the public half. (Some panels offer to generate a key pair and let you download the private key. It works, but making your own is safer: the private key has only ever been on your laptop.)

### Step 2: Copy the Public Key to the Server

Pick one of three ways. They all end the same: your public key on one line in `/root/.ssh/authorized_keys` on the server.

**A. With `ssh-copy-id`, from your laptop.** Classic VPS:

```bash
ssh-copy-id root@YOUR_SERVER_IP
```

NAT VPS:

```bash
ssh-copy-id -p YOUR_SSH_PORT root@SHARED_IP
```

Enter the root password one last time. This appends your public key to `~/.ssh/authorized_keys` on the server.

**B. In the provider's panel.** Many panels have an "SSH public keys" box. On your laptop, print the public key and copy the whole line:

```bash
cat ~/.ssh/id_ed25519.pub
```

Paste it into the box, give it a label, and save. Panels install it for **root** only; section 3 gives it to your own user.

**C. By hand, in the provider's web console.** If the panel has a browser console but no key box, log in there as root and paste your public key (the line from `cat` above) between the quotes:

```bash
mkdir -p ~/.ssh && chmod 700 ~/.ssh
echo 'ssh-ed25519 AAAA...your key... my laptop' >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
cat ~/.ssh/authorized_keys
```

The last line should print your key back on one line. Some consoles cannot paste; then use B, or A from another network.

Whichever way you used, check on the server:

```bash
ls -l /root/.ssh/authorized_keys
```

**If it goes wrong:**

- `ERROR: No identities found` from `ssh-copy-id`: your laptop has no key yet. Do step 1 first, on the laptop.
- `Proxy error: "HTTP/1.0 503 Service Unavailable"`: SSH on this machine goes through a proxy that refuses your server. Work laptops often route all SSH through a company proxy (look for a `ProxyCommand` under `Host *` in `~/.ssh/config`). Going around it may break your company's rules, so use B or C, and connect from a personal machine.
- `Operation timed out`: the network you are on blocks direct SSH, or the port is wrong. Check the port in your panel; on a work or office network, use B or C instead.

### Step 3: Test Key Login in a Second Session

> **Lockout warning:** Do not disable password login until key login is proven. Keep your current session open, open a **new terminal window**, and connect again. If the new session logs you in without asking for the server password (a key passphrase prompt is fine), keys work. If anything goes wrong, your first session is still open to fix it. If this machine cannot reach the server at all (a work network, say), keep password login on and skip section 5 until you have logged in with the key from a machine that can.

### Step 4 (Optional but Lovely): An SSH Config Shortcut

So you never type the port and shared IP again, add this to `~/.ssh/config` on your laptop:

```text
Host vps
    HostName SHARED_IP
    Port YOUR_SSH_PORT
    User root
```

Now `ssh vps` just works. We will change `User` to your own user in the next section.

## 3. Create Your Own User Account

This is the single most important security step. We will create a standard user account and give it administrative privileges using the `sudo` command.

### Step 1: Create the New User

Replace `devuser` with a username you like.

```bash
adduser devuser
```

### Step 2: Grant Administrative Privileges

Add your new user to the `sudo` group, which allows it to run commands as the administrator.

```bash
usermod -aG sudo devuser
```

### Step 3: Give Your User the SSH Key Too

Still as root, first check that root has the key file from section 2:

```bash
ls -l /root/.ssh/authorized_keys
```

If it says `No such file or directory`, the key never reached the server: go back to section 2, step 2 (the panel box, B, is the easiest). Or, from your laptop, send the key straight to the new user (it asks for that user's password once), then go to step 4:

```bash
ssh-copy-id -p YOUR_SSH_PORT devuser@SHARED_IP   # classic VPS: ssh-copy-id devuser@YOUR_SERVER_IP
```

If the file is there, copy it to your new user so key login works for them as well. A key added in the panel lands in root's file only, so this copy is the step that gives it to your user:

```bash
mkdir -p /home/devuser/.ssh
cp /root/.ssh/authorized_keys /home/devuser/.ssh/
chown -R devuser:devuser /home/devuser/.ssh
chmod 700 /home/devuser/.ssh
chmod 600 /home/devuser/.ssh/authorized_keys
```

### Step 4: Log In as Your New User

Open a new terminal and log in as the new user (classic: `ssh devuser@YOUR_SERVER_IP`; NAT: `ssh -p YOUR_SSH_PORT devuser@SHARED_IP`). Confirm `sudo whoami` prints `root`. Update the `User` line in your `~/.ssh/config` to `devuser`.

From now on, you should **always** log in with this user.

### Logging In Again Later

**From your computer, over SSH:**

```bash
ssh -p YOUR_SSH_PORT devuser@SHARED_IP   # classic VPS: ssh devuser@YOUR_SERVER_IP
ssh vps                                  # if you added the shortcut
```

It should not ask for the server password, though it may ask for your key's passphrase.

**From the provider's web console:** at the `login:` prompt type `devuser`, then that user's password. Nothing appears on screen while you type a password; that is normal.

- **Console already logged in as root?** Some providers open it straight into a root shell, with no `login:` prompt, and `exit` does not get you out. Switch with `su - devuser`, type `exit` to return to root, and close the browser tab when you are done.
- **Leaving:** `exit` ends the current session. If you got there with `su`, it drops you back to root; type `exit` again to reach `login:`.

**Not sure who or where you are?** Read the prompt, or run `whoami`. `devuser@your-server:~$` is your user on the server, `root@your-server:~#` is root on the server, and anything else is probably your own computer.

## 4. Update the System and Install Essential Tools

### Step 1: Update the System

This command downloads the latest list of available software (`update`) and then installs those updates (`upgrade`).

```bash
sudo apt update && sudo apt upgrade -y
```

If a full-screen question appears about a changed configuration file (often `sshd_config`), choose **keep the local version currently installed**.

### Step 2: Install Basic Tools

```bash
sudo apt install curl git vim htop unzip -y
```

Notice there is no web server here yet. On a NAT VPS, your provider's reverse proxy already handles incoming web traffic, and your app will listen on an internal port — you may never need Nginx. On a classic VPS we will install Nginx in the classic-path section near the end.

### Step 3: Automatic Security Updates

So the box patches itself even when you forget it exists:

```bash
sudo apt install unattended-upgrades -y
sudo dpkg-reconfigure -plow unattended-upgrades
```

Choose "Yes". This installs security updates automatically; it does not reboot the server on its own by default.

### Step 4: Set Your Timezone and Hostname

Correct server time is important for logs. And a hostname makes prompts and logs recognisable.

```bash
# Find your timezone (press 'q' to quit the list)
timedatectl list-timezones

# Set your timezone (replace with your own)
sudo timedatectl set-timezone Asia/Kolkata

# Name the box after its job
sudo hostnamectl set-hostname vps
```

## 5. Harden SSH: Disable Password and Root Login

After this section, SSH accepts only your key, and root cannot log in over SSH at all. Bots guessing passwords on your SSH port get nowhere, however good the guess.

### Before You Start: Have a Way Back In

Do this only when you have a way back in that does not depend on it working. Either of these is enough:

- **Key login is proven:** your user logs in with the key in a fresh session, `sudo` works for that user, and you keep one working session open the whole time.
- **The provider's web console works:** the panel's browser console is not SSH, so turning off SSH passwords cannot lock you out of it. Check first that it shows a real login screen (like `your-server login:`). If it is a "web SSH" box that asks for a password, it may stop working too; then wait until key login is proven.

The console route is the one to use when your own machine cannot reach the server yet, for example a work laptop behind a company proxy (section 2).

> **If your console opens straight into root without asking for a password,** your provider account *is* root access to the server. A root password does not protect that door. Give the panel account a long, unique password and turn on two-factor login if offered.

### Step 1: Turn Off Passwords and Root for SSH

Create a small override file instead of editing the main config:

```bash
echo -e "PasswordAuthentication no\nPermitRootLogin no\nPubkeyAuthentication yes" | sudo tee /etc/ssh/sshd_config.d/00-hardening.conf
```

The `00-` in the name matters. SSH reads the files in that folder in alphabetical order, and **the first value it finds wins**. Many server images ship a `50-cloud-init.conf` that says `PasswordAuthentication yes`; a file named `hardening.conf` sorts after it and would be silently ignored.

Then validate the config and restart SSH (on Debian the service is called `ssh`). `sshd -t` prints nothing when the config is fine:

```bash
sudo sshd -t && sudo systemctl restart ssh
```

### Step 2: Check What SSH Actually Uses

Do not trust the file; ask SSH:

```bash
sudo sshd -T | grep -E "passwordauthentication|permitrootlogin|pubkeyauthentication"
```

You want:

```text
permitrootlogin no
pubkeyauthentication yes
passwordauthentication no
```

If one still says `yes`, find the file that sets it:

```bash
grep -r "PasswordAuthentication\|PermitRootLogin" /etc/ssh/sshd_config /etc/ssh/sshd_config.d/
```

### Step 3: Prove You Can Still Get In

Open a new terminal and confirm `ssh vps` (or your full command) still logs you in as your user, or log out of the web console and back in. Only then close the old sessions. If the new login fails, your still-open session or the console can undo it:

```bash
sudo rm /etc/ssh/sshd_config.d/00-hardening.conf && sudo systemctl restart ssh
```

### What Still Uses Your Password

Your user keeps its password. Only SSH stops accepting it:

| How you get in | Password? |
|---|---|
| SSH as your user | No: only your key |
| SSH as root | No: not even with a key |
| The provider's web console | It is not SSH: it asks for a password, or opens straight into root |
| `sudo`, once logged in | Yes: your user's password |

So keep both passwords (your user's and root's) in a password manager. They are not used for SSH any more, but they are your way back in.

### If You Change or Lose Your Computer

Your private key lives only on your computer. If that computer is gone:

1. Log in to the provider's panel and open the web console.
2. Log in as your user with its password. If the console opens as root, you do not need it, and `passwd devuser` sets a new one.
3. Make a key on the new computer (section 2, step 1) and add its public key: in the panel's key box (then copy it to your user, as in section 3) or by hand in the console.
4. SSH from the new computer works again.

You are only truly locked out if you lose the panel account, or, where the console asks for a login, both passwords. Protect the panel account with a strong password, and turn on two-factor login if the provider offers it: it is now your master key. Do not copy your private key around as a backup; make a new key on each new machine, and add a second one from another device if you want a spare.

## 6. Firewall, fail2ban, Swap, and Logs

### Firewall

**Classic VPS:** use `ufw` (Uncomplicated Firewall). Allow SSH *before* enabling it, or you will lock yourself out:

```bash
sudo apt install ufw -y
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

`allow OpenSSH` opens port 22 only. Check which port SSH really listens on with `sudo ss -tlnp | grep ssh`; if it is not 22, run `sudo ufw allow THAT_PORT/tcp` **before** `ufw enable`.

**NAT VPS:** be careful. Your forwarded ports *are* your firewall — nothing reaches your container except the ports the provider forwards and the domains you register. Inside an LXC container, `ufw`/iptables may not work at all, or may behave unexpectedly. Do not fight it, and never add a rule that could block your only SSH path. The real rules are: only register domains you mean to expose, only run services on forwarded ports that you mean to expose, and keep SSH key-only.

### fail2ban

`fail2ban` watches login logs and temporarily bans IPs that keep failing. With password login disabled it matters less, but it still quiets brute-force noise:

```bash
sudo apt install fail2ban -y
sudo systemctl enable --now fail2ban
```

On a NAT VPS, check what source IP your SSH log actually sees. If all connections appear to come from the provider's proxy address, a ban could block everyone including you — in that case, skip fail2ban; key-only login is already doing the real work.

### A Small Swap File

On 1–2 GB of RAM, a swap file turns an out-of-memory crash into a slow moment instead. (Skip this if your provider forbids swap or the command fails inside LXC — some containers cannot create swap, and that is not your fault.)

```bash
sudo fallocate -l 1G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### Cap the Logs

On a small disk, unbounded logs are how servers die quietly. Limit the systemd journal:

```bash
sudo mkdir -p /etc/systemd/journald.conf.d
echo -e "[Journal]\nSystemMaxUse=200M" | sudo tee /etc/systemd/journald.conf.d/size.conf
sudo systemctl restart systemd-journald
```

### Take a Snapshot

If your provider offers snapshots, take one now — a clean, hardened, empty box. That is your reset button while learning. Name it something like `hardened-clean`.

## 7. Point a Domain at the Server (DNS)

Use a **subdomain** for the box, e.g. `vps.your-domain.com` (mine is `vps.eknath.dev`). That keeps your main website and email exactly where they are.

> **Do not touch MX records.** MX records control where your domain's email is delivered. Adding one `A` record for a subdomain is safe; changing MX can silently break `mail@your-domain.com` forwarding. Add only what this section says.

Where you edit DNS depends on your setup: your registrar, Cloudflare, or — as in my case — your existing web host's panel. The record is the same everywhere:

- **NAT VPS:** in the provider panel, register the subdomain and note the **routing IP** and **internal port** they give you (mine was internal target `127.0.0.1:3000`). Then add an `A` record: name `vps`, value = the provider's routing IP, TTL as low as offered (300 if available). Their reverse proxy reads the domain name, forwards to your internal port, and issues the Let's Encrypt certificate for you. **No Certbot, no Nginx needed for this path.**
- **Classic VPS:** add an `A` record: name `vps` (or `@` and `www` for a main site), value = your server's own IP.

Two common slips: entering the name as `vps.your-domain.com` in a panel that already appends the domain (creating `vps.your-domain.com.your-domain.com`), and — on Cloudflare — leaving the orange-cloud proxy on, which can fight the NAT provider's certificate routing. If you use Cloudflare for a NAT domain, set that record to **DNS only** (grey cloud), at least until everything works.

### Verify DNS Like an Agent Would

Propagation takes minutes on Cloudflare and sometimes 15–60 minutes (occasionally longer) through a web host panel. Instead of guessing, check with a tool that queries public resolvers — I used my own [site-check tool](https://tools.eknath.dev/site-check/): it showed the `A` record pointing at the provider IP and confirmed Google and Cloudflare resolvers agreed, even while my local network still had a stale answer. Ignore SPF/DMARC warnings for the subdomain; it will never receive mail, and that is fine.

## 8. The Smoke Test: Prove the Whole Chain

Before installing anything real, prove that DNS → provider proxy → TLS → your box all work. SSH in and run a throwaway web server on the internal port your provider gave you (3000 in my case):

```bash
mkdir -p /tmp/smoke && cd /tmp/smoke
echo "it works" > index.html
python3 -m http.server 3000
```

Run it from that empty folder, never from your home directory: this server publishes **every file** in the folder it starts in, hidden ones included, to anyone on the internet.

Now open `https://vps.your-domain.com` in a browser:

- **The words "it works"** — everything works. DNS, routing, certificate and your server are all correct. 🎉
- **A 502 / bad gateway error from the provider** — DNS and TLS are fine, but nothing is listening on the internal port (or it crashed). The problem is inside the box, not in DNS.
- **"Server not found"** — DNS has not propagated yet, or the record is wrong. Recheck the record name and value, then wait.

Press `Ctrl+C` to stop the test server. That one line of text is the whole factory floor proven.

## 9. Classic VPS Path: Nginx + Certbot

*Skip this section on a NAT VPS — your provider's Auto-TLS already did this job. This is for a classic VPS with its own IP.*

### Step 1: Install Nginx and Create a Site

```bash
sudo apt install nginx -y
sudo mkdir -p /var/www/your-domain.com/html
sudo chown -R $USER:$USER /var/www/your-domain.com/html
echo "<h1>Hello from my Nginx Site!</h1>" | sudo tee /var/www/your-domain.com/html/index.html
```

Create a server block:

```bash
sudo nano /etc/nginx/sites-available/your-domain.com
```

```nginx
server {
    listen 80;
    listen [::]:80;

    root /var/www/your-domain.com/html;
    index index.html;

    server_name your-domain.com www.your-domain.com;

    location / {
        try_files $uri $uri/ =404;
    }
}
```

Enable it, test, and restart:

```bash
sudo ln -s /etc/nginx/sites-available/your-domain.com /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

Once DNS has updated, `http://your-domain.com` should show your message.

### Step 2: HTTPS with Certbot

```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx
```

Certbot will ask for your email, agreement to the terms, and whether to redirect HTTP to HTTPS (choose yes). Certificates last 90 days and renew automatically; test with:

```bash
sudo certbot renew --dry-run
```

To add a subdomain later, repeat the directory + server block steps and run `sudo certbot --nginx` again.

## 10. What NOT to Install Yet, and What Comes Next

The first hour ends with a hardened, empty, reachable box. Resist filling it immediately. When you do add your real project, keep these rules:

- **Build elsewhere, ship the artifact.** Never run Gradle, a big `npm install`, or a compiler toolchain on a 1–2 GB box — builds are the memory hog, not runtimes. Build on your laptop or in CI, copy the finished jar/binary/bundle over, and run that.
- **Run your app as a systemd service**, listening on the internal port (3000), so it restarts on reboot and after crashes. A minimal unit for a Kotlin/Ktor app looks like:

```ini
[Unit]
Description=My app
After=network.target

[Service]
User=devuser
WorkingDirectory=/home/devuser/app
ExecStart=/usr/bin/java -Xmx256m -jar /home/devuser/app/app.jar
Environment=PORT=3000
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

Save it as `/etc/systemd/system/myapp.service`, then `sudo systemctl enable --now myapp` and watch it with `journalctl -u myapp -f`. A tuned Ktor service idles around 80–150 MB — Java is only heavy when the framework and heap settings are careless.

- **Choose the database by memory budget.** SQLite is nearly free and is the right default for a personal, single-writer app. PocketBase (one binary, SQLite inside, ~30–50 MB idle) adds an API and admin UI. PostgreSQL is fine too with tuned-down settings (`shared_buffers = 128MB`), roughly 150–250 MB total. What does not fit on a small box is everything at once: Postgres + Redis + a Node app + Docker overhead + a JVM, all unconfigured.
- **Back up off the box from day one.** The database file is the precious thing; the server is replaceable. Cron a copy of your data to somewhere else — your laptop, object storage, even a private git repo for small files. A snapshot at the provider is a convenience, not a backup strategy.
- **Keep mail off the box.** Especially on NAT (blocked ports, shared reputation), but honestly on any small VPS. Forwarding plus a send-as relay, or a real mail provider, beats running your own mail server.

My own next tenant for this box is [Sethu](https://sethu.eknath.dev/), a small backend I built for it: tables with a REST API, webhooks and cron jobs, in one Go program with SQLite. It follows the rules above: built elsewhere, run by systemd, listening on port 3000. Stop the smoke-test server first, then follow [its install guide](https://sethu.eknath.dev/guides/install.html).

## 11. First-Hour Checklist

- [ ] Chose plan and OS deliberately (NAT vs classic, RAM headroom, Debian)
- [ ] First login done, root password changed
- [ ] SSH key generated on my computer, copied, **tested in a second session**
- [ ] Own sudo user created, key login works for that user
- [ ] System updated, essential tools installed, unattended-upgrades on
- [ ] Timezone and hostname set
- [ ] Password and root SSH login disabled — after verifying key login or the web console; `sshd -T` shows both as `no`
- [ ] My user's and root's passwords saved in a password manager; panel account has a strong password (and 2FA if offered)
- [ ] Firewall handled appropriately for the server type (ufw on classic; forwarded ports are the firewall on NAT)
- [ ] fail2ban considered (skipped if NAT source IPs make bans dangerous)
- [ ] Swap file added if the container allows it; journal logs capped
- [ ] Snapshot of the clean hardened box taken
- [ ] Subdomain `A` record added; **MX records untouched**
- [ ] DNS verified with a public-resolver tool, not just my local network
- [ ] Smoke test passed: `python3 -m http.server 3000` visible over HTTPS
- [ ] Nothing personal installed yet — that comes next, built elsewhere

## 12. Quick Tips and Best Practices

- **Keep Your System Updated:** unattended-upgrades handles security patches; still run `sudo apt update && sudo apt upgrade -y` yourself now and then.
- **Be Careful with Commands:** Don't run scripts or commands from the internet without understanding what they do.
- **Never close your last working SSH session** while changing SSH or firewall settings. Open a new session to prove the change worked, then close the old one.
- **The box is replaceable; your data is not.** Backups live off the server, code lives in git.
- **Small is a feature.** A $1–2/month server that runs your personal backend, cron jobs and experiments teaches you more than a big cloud account — and it cannot surprise you with a bill.
