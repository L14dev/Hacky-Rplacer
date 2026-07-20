(function () {
	// https://github.com/Zekiah-A/shared-ipc/blob/main/src/index.js#L150
	function isIpcMessage(obj) {
		if (!obj || typeof obj !== "object") {
			return false;
		}

		const expectedProps = ["call", "data", "handle", "source"];
		const actualProps = Object.keys(obj);

		for (const prop of expectedProps) {
			if (!(prop in obj)) {
				return false;
			}
		}

		for (const prop of actualProps) {
			if (!expectedProps.includes(prop)) {
				return false;
			}
		}

		return true;
	}

	class haxor {
		wsCapsule;
		canvas;
		hCaptchaMenu;
		turnstileMenu;
		punishmentMenu;
		canvasCtx;
		palette;
		config;
		template;
		progressIndicator;
		updateTemplateButton;
		pauseButton;
		canvasImageData;
		canvasView;
		img;
		punishmentTimeout;
		turnstileTimeout;
		noGameTimeout;
		actInterval;
		failInterval;
		workurl;
		failCount = 0;
		botPaused = false;
		pixels = [];

		constructor() {
			this.noGameTimeout = setTimeout(() => this.reloadPage(), 45000);
		}

		setCooldown(ms) {
			if (this.actInterval === undefined)
				this.act();
			else
				clearInterval(this.actInterval);

			if (this.failInterval !== undefined)
				clearInterval(this.failInterval);

			this.actInterval = setInterval(() => this.act(), ms);
			this.failInterval = setInterval(() => {
				if (this.failCount > 0)
					this.failCount--;
			}, 4 * ms);
		}

		initPalette() {
			clearTimeout(this.noGameTimeout);
			this.initPauseButton();
			this.initUpdateTemplateButton();

			this.hCaptchaMenu = document.querySelector("#hCaptchaMenu");
			this.turnstileMenu = document.querySelector("#turnstileMenu");
			this.punishmentMenu = document.querySelector("#punishmentMenu");
			this.palette = new Map();

			for (const colourEl of document.querySelector("#colours").children) {
				const colour = colourEl.style.background.match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d\.]+))?/).slice(1).map((channel) => parseFloat(channel ?? 1));

				this.palette.set((colour[0] << 24 | colour[1] << 16 | colour[2] << 8 | Math.round(colour[3] * 255)) >>> 0, colourEl.firstChild.textContent);
			}

			if (this.template)
				this.processTemplate();
		}

		async loadConfig(url) {
			this.workurl = new URL(url);
			this.config = await fetch(this.workurl + "config.json");
			this.config = await this.config.text();
			this.config = JSON.parse(this.config);

			await this.loadTemplate();
		}

		async loadTemplate() {
			this.img = new Image();
			this.img.src = `${this.workurl}${this.config.image}?t=${Date.now()}`;

			await this.img.decode();

			const tempCanvas = document.createElement("canvas");

			tempCanvas.width = this.img.width;
			tempCanvas.height = this.img.height;

			const tempCanvasCtx = tempCanvas.getContext("2d");

			tempCanvasCtx.drawImage(await createImageBitmap(this.img), 0, 0)

			this.template = new DataView(tempCanvasCtx.getImageData(0, 0, this.img.width, this.img.height).data.buffer);

			if (this.palette)
				this.processTemplate();
		}

		processTemplate() {
			for (let i = 0; i < this.template.byteLength; i += 4) {
				let colour = this.template.getUint32(i);

				if (this.palette.has(colour) || (colour & 0xFF) !== 0xFF)
					continue;

				const pColour = [];

				for (const c of this.palette) {
					const coldiff = Math.abs((c[0] >> 24) - (colour >> 24)) + Math.abs(((c[0] & 0xFF0000) >> 16) - ((colour & 0xFF0000) >> 16)) + Math.abs(((c[0] & 0xFF00) >> 8) - ((colour & 0xFF00) >> 8)) + Math.abs((c[0] & 0xFF) - (colour & 0xFF));

					if (!pColour.length || coldiff <= pColour[0]) {
						pColour[0] = coldiff;
						pColour[1] = c[0];
					}
				}

				this.template.setUint32(i, pColour[1]);
			}
		}

		initBoard() {
			this.canvas = document.querySelector("#canvas");
			this.canvasCtx = this.canvas.getContext("2d", {willReadFrequently: true});
			this.canvasImageData = this.canvasCtx.getImageData(0, 0, canvas.width, canvas.height)
			this.canvasView = new DataView(this.canvasImageData.data.buffer);
		}

		onDisconnect() {
			this.reloadPage();
		}

		onCooldown(ms) {
			this.setCooldown(ms);
		}

		coordsToCanvasIndex(x, y) {
			return y * this.canvas.width + x;
		}

		indexToCanvasCoords(i) {
			let x = i % this.canvas.width, y = (i - x) / this.canvas.width;

			return [x, y];
		}

		onRejectedPixel(position, colour) {
			if (!this.canvasView || !this.palette)
				return;

			this.canvasView.setUint32(4 * position, this.palette.keys().toArray()[colour]);

			let [x, y] = this.indexToCanvasCoords(position);

			if (x >= this.config.x && x < this.img.width + this.config.x && y >= this.config.y && y < this.img.height + this.config.y) {
				let col2place = this.template.getUint32(4 * ((y - this.config.y) * this.img.width + x - this.config.x));

				if ((col2place & 0xFF) === 0xFF) {
					if (col2place !== this.palette.keys().toArray()[colour]) {
						if (!this.pixels.includes(position))
							this.pixels.unshift(position);
					} else {
						let i = this.pixels.indexOf(position);

						if (i > -1)
							this.pixels.splice(i, 1);
					}
				}
			}

			this.showProgress(`pixel rejected at (${x},${y})!`);

			if (++this.failCount === 3)
				this.reloadPage();
		}

		onPixels(pixels) {
			if (!this.canvasView || !this.palette)
				return;

			for (const pixel of pixels) {
				this.canvasView.setUint32(4 * pixel.position, this.palette.keys().toArray()[pixel.colour]);
				
				if (this.pixels.length > 0) {
					let [x, y] = this.indexToCanvasCoords(pixel.position);

					if (x >= this.config.x && x < this.img.width + this.config.x && y >= this.config.y && y < this.img.height + this.config.y) {
						let colour = this.template.getUint32(4 * ((y - this.config.y) * this.img.width + x - this.config.x));

						if ((colour & 0xFF) === 0xFF) {
							if (colour !== this.palette.keys().toArray()[pixel.colour]) {
								if (!this.pixels.includes(pixel.position)) {
									if (this.config.defend) {
										this.pixels.unshift(pixel.position);
										this.showProgress(`defending pixel at (${x},${y}).`);
									} else {
										this.pixels.push(pixel.position);
										this.showProgress(`pixel ruined at (${x},${y}).`);
									}
								}
							} else {
								let i = this.pixels.indexOf(pixel.position);

								if (i > -1)
									this.pixels.splice(i, 1);

								this.showProgress(`pixel fixed at (${x},${y}).`);
							}
						}
					}
				}
			}
		}

		findPixels() {
			this.pixels.splice(0);

			if (this.config.method === "spiral") {
				const x = Math.floor(this.img.width / 2);
				const y = Math.floor(this.img.height / 2);

				for (let r = 0; x + r < this.img.width || x - r >= 0 || y + r < this.img.height || y - r >= 0; r++) {
					const sx = x - r, sy = y - r;
					let cx = sx, cy = sy;

					do {
						if (this.img.width > cx && cx >= 0 && this.img.height > cy && cy >= 0) {
							if ((this.template.getUint32(4 * (cy * this.img.width + cx)) & 0xFF) === 0xFF && this.template.getUint32(4 * (cy * this.img.width + cx)) !== this.canvasView.getUint32(4 * this.coordsToCanvasIndex(cx + this.config.x, cy + this.config.y)))
								this.pixels.push(this.coordsToCanvasIndex(cx + this.config.x, cy + this.config.y));
						}

						if (cy === y - r && cx < x + r)
							cx++;
						else if (cy === y + r && cx > x - r)
							cx--;
						else if (cx === x + r && cy < y + r)
							cy++;
						else if (cx === x - r && cy > y - r)
							cy--;
					} while (cx !== sx || cy !== sy)
				}
			} else {
				for (let y = 0; y < this.img.height; y++) {
					for (let x = 0; x < this.img.width; x++) {
						if ((this.template.getUint32(4 * (y * this.img.width + x)) & 0xFF) === 0xFF && this.template.getUint32(4 * (y * this.img.width + x)) !== this.canvasView.getUint32(4 * this.coordsToCanvasIndex(x + this.config.x, y + this.config.y)))
							this.pixels.push(this.coordsToCanvasIndex(x + this.config.x, y + this.config.y));
					}
				}

				if (this.config.method === "random") {
					for (let i = 0; i < this.pixels.length; i++) {
						let ri = Math.floor(Math.random() * this.pixels.length);
						let pri = this.pixels[ri];
					
						this.pixels[ri] = this.pixels[i];
						this.pixels[i] = pri;
					}
				}
			}

			if (this.config.reverse)
				this.pixels.reverse();

			return !!this.pixels.length
		}

		initUpdateTemplateButton() {
			if (this.updateTemplateButton)
				return;

			this.updateTemplateButton = document.createElement("button");
			this.updateTemplateButton.textContent = "Update template";

			this.updateTemplateButton.setAttribute("style", "z-index: 70; position: absolute; left: 50%; top: 50px; transform: translateX(-50%);");
			this.updateTemplateButton.addEventListener("click", async () => {
				await this.loadConfig(this.workurl);
				this.findPixels();
				this.showProgress('template updated!');
			});

			document.querySelector("#maincontent").appendChild(this.updateTemplateButton);
		}

		initPauseButton() {
			if (this.pauseButton)
				return;

			this.pauseButton = document.createElement("button");
			this.pauseButton.textContent = "Pause";

			this.pauseButton.setAttribute("style", "z-index: 71; position: absolute; left: 50%; top: 90px; transform: translateX(-50%);");
			this.pauseButton.addEventListener("click", () => {
				this.botPaused = !this.botPaused;
				this.pauseButton.textContent = this.botPaused ? "Resume" : "Pause";
			});

			document.querySelector("#maincontent").appendChild(this.pauseButton);
		}

		showProgress(msg = undefined) {
			if (!this.config.displayProgress)
				return;

			if (!this.progressIndicator) {
				this.progressIndicator = document.createElement("label");
				this.progressIndicator.setAttribute("style", "z-index: 69; position: absolute; left: 50%; transform: translateX(-50%);");

				document.querySelector("#maincontent").appendChild(this.progressIndicator);
			}

			this.progressIndicator.textContent = `Progress: ${this.pixels.length > 0 ? `${this.pixels.length} pixels left` : 'done'}${msg ? `, ${msg}` : '.'}`;
		}

		act() {
			if (!this.canvasView || !this.config || !this.template || !this.palette || this.botPaused)
				return;

			if (this.config.unattended) {
				if (this.hCaptchaMenu.getAttribute("open")) {
					this.reloadPage();

					return;
				}

				if (this.turnstileMenu.getAttribute("open")) {
					if (this.turnstileTimeout === undefined)
						this.turnstileTimeout = setTimeout(() => this.reloadPage(), 45000);

					return;
				} else if (this.turnstileTimeout !== undefined) {
					clearTimeout(this.turnstileTimeout);

					this.turnstileTimeout = undefined;
				}
			} else if (this.hCaptchaMenu.getAttribute("open") || this.turnstileMenu.getAttribute("open")) {
				return;
			}

			if (this.punishmentMenu.getAttribute("open")) {
				if (this.punishmentTimeout === undefined)
					this.punishmentTimeout = setTimeout(() => this.reloadPage(), 30000);

				return;
			} else if (this.punishmentTimeout !== undefined) {
				clearTimeout(this.punishmentTimeout);

				this.punishmentTimeout = undefined;
			}

			if (!this.pixels.length && !this.findPixels())
				return;

			const [x, y] = this.indexToCanvasCoords(this.pixels.shift());
			const col2place = this.template.getUint32(4 * ((y - this.config.y) * this.img.width + x - this.config.x));

			if (col2place === this.canvasView.getUint32(4 * this.coordsToCanvasIndex(x, y))) {
				return this.act();
			} else {
				if (!this.palette.has(col2place))
					throw new Error(`Colour ${col2place.toString(16)} not found in palette!`);

				this.placePixel(this.coordsToCanvasIndex(x, y), this.palette.keys().toArray().indexOf(col2place));
			}

			this.showProgress(`placed pixel at (${x},${y}).`);
		}

		placePixel(position, colour) {
			this.wsCapsule?.postMessage({call: "putPixel", data: {position, colour}, handle: undefined, source: ""});
		}

		reloadPage() {
			window.location = window.location;
		}
	}
		
	const bot = new haxor();

	window.addEventListener("palette", (paletteEvent) => setTimeout(() => bot.initPalette()));
	window.addEventListener("boardloaded", async (boardLoadedEvent) => setTimeout(() => bot.initBoard()));
	window.addEventListener("disconnect", (disconnectEvent) => bot.onDisconnect());
	window.addEventListener("rejectedpixel", (pixelsEvent) => bot.onRejectedPixel(pixelsEvent.detail.position, pixelsEvent.detail.colour));
	window.addEventListener("pixels", (pixelsEvent) => bot.onPixels(pixelsEvent.detail.pixels));
	window.addEventListener("cooldown", (cooldownEvent) => bot.onCooldown(cooldownEvent.detail.cooldown));
	window.addEventListener("exturl", (e) => bot.loadConfig(e.detail));

	const rpostMessage = Worker.prototype.postMessage;

	Object.defineProperty(Worker.prototype, "postMessage", {
		value: function (...data) {
			if (isIpcMessage(...data))
				bot.wsCapsule = this;

			if (bot.config?.tempdev && data[0]?.call === "connect") {
				const hex = "0123456789abcdef";
				let newDevice = new Array(32);

				for (let i = 0; i < 32; i++)
					newDevice[i] = hex[Math.trunc(Math.random() * 16)];

				data[0].data.device = newDevice.join("");
			}

			return rpostMessage.call(this, ...data);
		}
	});
})();