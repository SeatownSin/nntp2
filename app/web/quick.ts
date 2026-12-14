/**
 * Finds out whether a text can be formatted without freezing the page. Some
 * Markdown takes minutes to parse, nothing about the text says which, and
 * parsing cannot be stopped. So a worker, which can be, tries it first.
 */

/** The longest text that is quick whatever is in it, in characters. */
export const SHORT = 1_000;

/** How long the worker may take over one text, in milliseconds. */
export const LIMIT = 250;

/** How long an answer may take to arrive. A page that was busy hears its timer before an answer that came earlier. */
const GRACE = 50;

/** The worker, once it has loaded. */
let worker: Promise<Worker> | undefined;

/** Settles when the worker has nothing to do. */
let idle: Promise<unknown> = Promise.resolve();

/** What was found for each text, so that one is tried once for each time the page is loaded. */
const found = new Map<string, Promise<boolean>>();

/** Whether `text` was formatted within `LIMIT`. Texts are tried one at a time. */
export function isQuick(text: string): Promise<boolean> {
  const known = found.get(text);
  if (known !== undefined) return known;
  const answer = idle.then(() => tryIt(text)).catch(() => false);
  idle = answer;
  found.set(text, answer);
  return answer;
}

async function tryIt(text: string): Promise<boolean> {
  worker ??= load();
  const mine = await worker;
  return new Promise((resolve) => {
    const stop = () => {
      mine.terminate();
      worker = undefined;
      resolve(false);
    };
    let timer = setTimeout(() => {
      timer = setTimeout(stop, GRACE);
    }, LIMIT);
    mine.onmessage = ({ data }) => {
      clearTimeout(timer);
      resolve(data === true);
    };
    mine.postMessage(text);
  });
}

/** Starts the worker. It says when it is ready, so that loading it does not count as time taken by a text. */
function load(): Promise<Worker> {
  return new Promise((resolve, reject) => {
    const started = new Worker(new URL("./quickWorker.ts", import.meta.url), { type: "module" });
    started.onmessage = () => resolve(started);
    started.onerror = () => {
      worker = undefined;
      reject(new Error("could not start the worker"));
    };
  });
}
