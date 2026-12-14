/** Formats each text it is sent, and answers whether that worked. See `quick.ts`, which stops it when it takes too long. */
import { parse } from "./parse.ts";

onmessage = ({ data }: MessageEvent<string>) => {
  let worked = true;
  try {
    parse(data);
  } catch {
    worked = false;
  }
  postMessage(worked);
};

postMessage("ready");
