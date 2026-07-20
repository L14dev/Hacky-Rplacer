<h1 align="center">
	<img style="width: 15%" src="hackerman.jpg"/>
	<img style="width: 10%" src="https://upload.wikimedia.org/wikipedia/commons/0/0e/Place_2022.svg"/>
</h1>

# Hacky rplacer

This is a fork of `Drunken rplacer`, the goal of which is to free it from the massive dependency that the Chrome debugger is, while using more or less sophisticated methods to place pixels. Oh, and also add some fancy GUI elements to make it more user friendly.

But really, this is more for the education and research purposes than actual usage, which is why it's so impractical to use (see `How does it work` and `How to fix it`), the goal being showing the developers some of the loopholes their game has. The real stuff is made with Puppeteer, not the Chrome Extension API, anyways.

At most this extension should be used to protect arts from ongoing bot attacks on rplace.live, like a last resort (vigilante moderating), since the game no longer has active moderation, actively receives updates or anything, while constantly being under attack.

## Usage:
1. Clone the repo or download its code as a ZIP-file and unpack it in any directory
2. Navigate to `chrome://extensions/` in any Chromium-based browser and turn on developer mode
3. Load the folder containing `manifest.json` via the button `Load unpacked`
4. Put your template anywhere in the extension's directory (it's recommended to pre-dither it using any tools like ffmpeg beforehand)
5. Edit `config.json` to configure:
	* the coordinates of the template image
	* the path to the template, relative to the manifest's location
	* the pixel-placing pattern (linear (default), spiral, random) and whether it's reversed
	* defense mode (true — immediately fix incorrect incoming pixels, false — handle them later)
	* progress display (the amount of pixels left to be placed plus an additional message)
	* unattended mode (automatically restart the game for the player if something goes wrong) (might waste bandwidth if actually left unattended, avoid)
6. Visit rplace.live, and the extension will automatically start sending pixels to the server
7. Pause it or update the template and the config with the buttons if needed

## How does it work:
This extension relies entirely on the rplace.live-related quirks — specifically, the way web workers are used by the game.

The game uses an obfuscated script as a worker that serves as an interface to interact with the server through websockets. It sends messages to the worker using Zekiah's `shared-ipc` library, which uses the `postMessage` method of workers.

The way this extension works is: it hooks the said method to redirect the control flow to the content script. The method receives the worker itself as the `this` argument, and what we do is just expose it to the rest of the code to be used as is.

## How to fix it:
From the game's perspective, the `Worker` class has a non-standard `postMessage` function, which could easily be checked using something as simple as `toString` (the original function has native code, and the hooked one doesn't), or just comparing this `toString` to any other. It's impossible to replace all methods to make this totally unfixable.

But this really just fixes this specific extension, and that wasn't the goal. All the JS bots ever made for rplace.live rely on the worker, which is too easy to hijack. The worker should probably just somehow verify that it's the game posting messages, not some random piece of code injected wherever.

## Can I use it though:
"Bots are allowed on this site, as long as they follow the rules, this means that they only place 1 tile per the time limit, and do not make use of any proxies or VPNs, or botnets of multiple devices (multiple bots all controlled by one machine/repo) to operate. Please use common sense, botting a massive area just to grief or print scams is obviously not going to fly and will be removed. Keep in mind we are not liable for any damage or malware you receive due to the use of a community bot, we recommend that you only make use of bots if they are trusted and open source, and you do so at your own risk." (zekiahepic <a href="https://discord.com/channels/960966748289507338/960970134313373777/960986507391434762">on the discord info-rules</a> channel) — via https://wiki.rplace.live/Rplace.tk

## Contacting:
If you have any concerns or questions, create an issue.