// A link to one organisation's action bridge. It speaks the open agentic web runtime's
// bridge protocol (runtime/action-transport.js), the same one a partner's assistant uses:
// reads run in a hidden frame on the organisation's own origin, and anything that changes
// a record runs in a window the visitor opens on that origin.
const PROTOCOL = "nsdeploy-actions-v1";
const HANDSHAKE_MS = 12_000;
const READ_MS = 15_000;
const WINDOW_MS = 300_000;

export class BridgeLink {
  /**
   * @param {{id: string, name: string, origin: string}} site The organisation.
   */
  constructor(site) {
    this.site = site;
    this.url = `${site.origin}/bridge/action-bridge.html`;
    this.frame = null;
    this.port = null;
    this.queue = Promise.resolve();
  }

  /** Open the popup for a change. Call it inside the visitor's click, before any await. */
  openWindow() {
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - 600) / 2));
    const top = Math.max(0, Math.round(window.screenY + 60));
    return window.open(this.url, "_blank", `popup,width=600,height=780,left=${left},top=${top}`);
  }

  /**
   * Run a read in the hidden frame. Reads on one link run one at a time, because a
   * bridge refuses a second request while one is running.
   */
  read(name, args = {}, slyData = {}) {
    const run = async () => {
      if (!this.port) {
        await this.connectFrame();
      }
      try {
        return await this.request(this.port, name, args, slyData, READ_MS);
      } catch (error) {
        // A dead frame is replaced on the next read.
        this.dropFrame();
        throw error;
      }
    };
    this.queue = this.queue.then(run, run);
    return this.queue;
  }

  /**
   * Run a change in the organisation's own window.
   *
   * @param {Window|null} popup The window from openWindow().
   */
  async write(name, args = {}, slyData = {}, popup) {
    if (!popup) {
      throw new Error(`Your browser blocked the ${this.site.name} window. Allow pop-ups for this page, then try again.`);
    }
    let port = null;
    let watch = null;
    try {
      port = await this.handshake(popup, WINDOW_MS);
      const closed = new Promise((resolve, reject) => {
        watch = setInterval(() => {
          if (popup.closed) {
            reject(new Error(`You closed the ${this.site.name} window. Nothing was confirmed there.`));
          }
        }, 400);
      });
      const result = await Promise.race([this.request(port, name, args, slyData, WINDOW_MS), closed]);
      // Leave the organisation's "Done" on screen for a moment before the window closes.
      setTimeout(() => popup.close(), 1400);
      return result;
    } catch (error) {
      popup.close();
      throw error;
    } finally {
      clearInterval(watch);
      port?.close();
    }
  }

  async connectFrame() {
    this.dropFrame();
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.title = `${this.site.name} action bridge`;
    frame.sandbox = "allow-scripts allow-same-origin";
    frame.src = this.url;
    document.body.append(frame);
    this.frame = frame;
    try {
      this.port = await this.handshake(frame.contentWindow, HANDSHAKE_MS);
    } catch (error) {
      this.dropFrame();
      throw error;
    }
  }

  dropFrame() {
    this.port?.close();
    this.port = null;
    this.frame?.remove();
    this.frame = null;
  }

  /** Wait for the bridge to say it is ready, then hand it one end of a private channel. */
  handshake(peer, timeoutMs) {
    const origin = this.site.origin;
    return new Promise((resolve, reject) => {
      const finish = () => {
        clearTimeout(timer);
        window.removeEventListener("message", receive);
      };
      const receive = event => {
        if (event.source !== peer || event.origin !== origin || event.data?.protocol !== PROTOCOL || event.data?.type !== "ready") {
          return;
        }
        finish();
        const channel = new MessageChannel();
        peer.postMessage({ protocol: PROTOCOL, type: "connect" }, origin, [channel.port2]);
        resolve(channel.port1);
      };
      const timer = setTimeout(() => {
        finish();
        reject(new Error(`${this.site.name} did not answer. Its site may be down. Nothing was sent.`));
      }, timeoutMs);
      window.addEventListener("message", receive);
    });
  }

  request(port, name, args, slyData, timeoutMs) {
    return new Promise((resolve, reject) => {
      const id = Math.floor(Math.random() * 1e9) + 1;
      const timer = setTimeout(() => reject(new Error(`${this.site.name} took too long to answer. The outcome is unknown: check its record before trying again.`)), timeoutMs);
      port.onmessage = ({ data }) => {
        if (data?.id !== id) {
          return;
        }
        clearTimeout(timer);
        if (data.ok) {
          resolve(data.value);
        } else {
          reject(new Error(data.error));
        }
      };
      port.start?.();
      port.postMessage({ id, type: "execute", name, args, requestId: crypto.randomUUID(), slyData });
    });
  }
}
