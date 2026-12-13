/** A key pair to make, sign with and break, on the cryptography page. It uses the tools' own code. */
import { useEffect, useId, useState } from "react";
import { readItem, writeItem } from "../src/item.ts";
import { type Identity, newIdentity } from "../src/keys.ts";
import { shortKey } from "./common.tsx";

const FIRST = "Hello from a key pair that was made in this page.";

/** Whether the text is a file its author signed, and if not, why. */
type Verdict = { readonly author: string } | { readonly problem: string };

async function check(text: string): Promise<Verdict> {
  try {
    return { author: (await readItem(new TextEncoder().encode(text))).key.author };
  } catch (e) {
    return { problem: e instanceof Error ? e.message : String(e) };
  }
}

export function KeyLab() {
  const [identity, setIdentity] = useState<Identity>();
  const [text, setText] = useState(FIRST);
  const [signed, setSigned] = useState("");
  const [file, setFile] = useState("");
  const [verdict, setVerdict] = useState<Verdict>();
  const [error, setError] = useState(false);
  const textId = useId();
  const fileId = useId();

  async function sign(as: Identity, body: string): Promise<void> {
    const { raw } = await writeItem(as, { body: new TextEncoder().encode(body) });
    const made = new TextDecoder().decode(raw);
    setSigned(made);
    setFile(made);
  }
  async function make(): Promise<void> {
    try {
      const made = await newIdentity();
      setIdentity(made);
      await sign(made, text);
    } catch {
      setError(true);
    }
  }

  // WebCrypto is outside React: the first key pair is made when the lab appears.
  useEffect(() => {
    void make();
  }, []);
  useEffect(() => {
    let current = true;
    void check(file).then((next) => current && setVerdict(next));
    return () => {
      current = false;
    };
  }, [file]);

  if (error) {
    return (
      <p role="alert">
        This browser cannot make the kind of key nntp2 uses, Ed25519. A current version of Chrome, Edge, Firefox or
        Safari can.
      </p>
    );
  }
  if (identity === undefined) return <p role="status">Making a key pair…</p>;

  return (
    <div className="lab">
      <div className="halves">
        <div className="half secret">
          <h3>secret</h3>
          <p className="key secret">{identity.secret}</p>
          <p className="small">
            The tools never show this, and you should never show yours. This one was made a moment ago and is gone
            when you leave the page.
          </p>
        </div>
        <div className="half public">
          <h3>public key</h3>
          <p className="key">{identity.publicKey}</p>
          <p className="small">Worked out from the secret. Give it to anyone.</p>
        </div>
      </div>
      <div className="row">
        <button type="button" className="secondary" onClick={() => void make()}>
          Make another key pair
        </button>
      </div>

      <div>
        <label htmlFor={textId}>Write something to sign</label>
        <textarea id={textId} rows={2} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="row">
        <button type="button" disabled={text.trim() === ""} onClick={() => void sign(identity, text)}>
          Sign it with the secret
        </button>
      </div>

      <div>
        <label htmlFor={fileId}>The signed file. Change anything in it.</label>
        <textarea id={fileId} className="file" rows={10} spellCheck={false} value={file} onChange={(e) => setFile(e.target.value)} />
      </div>
      {verdict !== undefined && "author" in verdict && (
        <p className="verdict good" role="status">
          Verified. This is exactly what the holder of {shortKey(verdict.author)} signed. The check used the file and
          the public key in it, and nothing else.
        </p>
      )}
      {verdict !== undefined && "problem" in verdict && (
        <p className="verdict bad" role="status">
          Not verified: {verdict.problem}. A reader treats this file as missing and shows no part of it.
        </p>
      )}
      {file !== signed && (
        <div className="row">
          <button type="button" className="secondary" onClick={() => setFile(signed)}>
            Put the file back as it was signed
          </button>
        </div>
      )}
    </div>
  );
}
