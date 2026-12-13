/**
 * The three things a key pair does, on the entry page: set up an identity,
 * sign something, make a connection. Each uses the tools' own code.
 */
import { useEffect, useId, useState } from "react";
import { readItem, writeItem } from "../src/item.ts";
import { type Identity, newIdentity } from "../src/keys.ts";
import { type Connection, formatConnection, HANDLE, type Profile, readProfile, writeProfile } from "../src/profile.ts";
import { shortKey } from "./common.tsx";
import { SignedFile } from "./Guide.tsx";
import { locationOf } from "./sim.ts";
import { type Judgement, judge } from "./trust.ts";

const text = (raw: Uint8Array): string => new TextDecoder().decode(raw);
const bytes = (s: string) => new TextEncoder().encode(s);

const STEPS = ["Set up an identity", "Sign something", "Make a connection"] as const;

export function Keys() {
  const [step, setStep] = useState(0);
  const [identity, setIdentity] = useState<Identity>();
  const [error, setError] = useState(false);

  if (error) {
    return (
      <p role="alert">
        This browser cannot make the kind of key nntp2 uses, Ed25519. A current version of Chrome, Edge, Firefox or
        Safari can.
      </p>
    );
  }
  return (
    <div className="keys">
      <div className="row tabs" role="group" aria-label="The three things a key pair does">
        {STEPS.map((name, i) => (
          <button key={name} type="button" aria-pressed={i === step} disabled={i > 0 && identity === undefined} onClick={() => setStep(i)}>
            <span className="n">{i + 1}</span> {name}
          </button>
        ))}
      </div>
      <div className="card stage">
        {step === 0 && (
          <SetUp
            identity={identity}
            make={() => void newIdentity().then(setIdentity, () => setError(true))}
            next={() => setStep(1)}
          />
        )}
        {step === 1 && identity !== undefined && <Sign identity={identity} next={() => setStep(2)} />}
        {step === 2 && identity !== undefined && <Connect identity={identity} />}
      </div>
    </div>
  );
}

function SetUp({ identity, make, next }: { identity: Identity | undefined; make: () => void; next: () => void }) {
  const [handle, setHandle] = useState("me");
  const [profile, setProfile] = useState("");
  const handleId = useId();
  const ok = HANDLE.test(handle);

  useEffect(() => {
    if (identity === undefined || !ok) return;
    let current = true;
    void writeProfile(identity, { handle }).then((raw) => current && setProfile(text(raw)));
    return () => {
      current = false;
    };
  }, [identity, handle, ok]);

  return (
    <>
      <h3>An identity is a key pair, and you make it yourself</h3>
      <p className="prose-wide">
        There is no form to fill in and nobody to ask. Your machine picks a random secret and works out the public key
        that goes with it. The public key is who you are from then on.
      </p>
      <div className="row">
        <button type="button" onClick={make}>
          {identity === undefined ? "Create a new identity" : "Create a different one"}
        </button>
      </div>
      {identity !== undefined && (
        <>
          <div className="halves enter" key={identity.publicKey}>
            <div className="half secret">
              <h4>secret · stays on your machine</h4>
              <p className="key secret">{identity.secret}</p>
              <p className="small">It signs. The tools never show it, and nobody can reset it: lose this file and the identity is gone. This one is thrown away when you leave the page.</p>
            </div>
            <div className="half public">
              <h4>public key · give it to anyone</h4>
              <p className="key">{identity.publicKey}</p>
              <p className="small">It checks what the secret signed, and the secret cannot be worked out from it.</p>
            </div>
          </div>
          <div className="field">
            <label htmlFor={handleId}>Choose a handle</label>
            <input id={handleId} value={handle} onChange={(e) => setHandle(e.target.value)} maxLength={64} />
            <p className="small muted">
              {ok
                ? "A handle is what you call yourself. It proves nothing, and two people can choose the same one."
                : "A handle is letters, digits, dots, dashes and underscores."}
            </p>
          </div>
          <p className="small muted">Your profile, signed with the secret. This file is all there is to an account:</p>
          <SignedFile text={profile} />
          <div className="row">
            <button type="button" onClick={next}>
              Next: sign something
            </button>
          </div>
        </>
      )}
    </>
  );
}

type Verdict = { readonly author: string } | { readonly problem: string };

function Sign({ identity, next }: { identity: Identity; next: () => void }) {
  const [post, setPost] = useState("Hello from a key pair that was made in this page.");
  const [signed, setSigned] = useState("");
  const [file, setFile] = useState("");
  const [verdict, setVerdict] = useState<Verdict>();
  const postId = useId();
  const fileId = useId();

  async function sign(): Promise<void> {
    const made = text((await writeItem(identity, { body: bytes(post) })).raw);
    setSigned(made);
    setFile(made);
  }
  // Signs the first text when this step appears, so that there is a file to change.
  useEffect(() => {
    void sign();
  }, [identity]);
  useEffect(() => {
    let current = true;
    readItem(bytes(file)).then(
      (item) => current && setVerdict({ author: item.key.author }),
      (e: unknown) => current && setVerdict({ problem: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      current = false;
    };
  }, [file]);

  return (
    <>
      <h3>Signing ties exact words to your key</h3>
      <p className="prose-wide">
        Your secret turns the bytes of a file into a signature, and your public key lets anyone check it. Change one
        character, in the text, the author or the signature, and the check fails.
      </p>
      <div className="field">
        <label htmlFor={postId}>Write something</label>
        <div className="row">
          <input id={postId} value={post} onChange={(e) => setPost(e.target.value)} />
          <button type="button" disabled={post.trim() === ""} onClick={() => void sign()}>
            Sign it
          </button>
        </div>
      </div>
      <div className="field">
        <label htmlFor={fileId}>
          The signed file <span className="try">change anything in it</span>
        </label>
        <textarea id={fileId} className="file" rows={9} spellCheck={false} value={file} onChange={(e) => setFile(e.target.value)} />
      </div>
      {verdict !== undefined && "author" in verdict && (
        <p className="verdict good" role="status">
          Verified. This is exactly what the holder of {shortKey(verdict.author)} signed. The check used the file and
          the public key in it, and asked no server.
        </p>
      )}
      {verdict !== undefined && "problem" in verdict && (
        <p className="verdict bad" role="status">
          Not verified: {verdict.problem}. A reader treats this file as missing and shows no part of it.
        </p>
      )}
      <p className="small muted prose-wide">
        A signature cannot be taken back. Once you publish a signed file, every copy of it stays provably yours, so
        you can remove your own copy and not the copies other people made.
      </p>
      <div className="row">
        {file !== signed && (
          <button type="button" className="secondary" onClick={() => setFile(signed)}>
            Put the file back
          </button>
        )}
        <button type="button" onClick={next}>
          Next: make a connection
        </button>
      </div>
    </>
  );
}

/** Phil, and someone else who took Phil's handle, each with a post. */
interface Others {
  readonly phil: Identity;
  readonly line: Connection;
  readonly posts: readonly { readonly from: string; readonly raw: Uint8Array<ArrayBuffer> }[];
}

async function makeOthers(): Promise<Others> {
  const [phil, other] = await Promise.all([newIdentity(), newIdentity()]);
  const say = async (as: Identity, words: string) => (await writeItem(as, { body: bytes(words) })).raw;
  return {
    phil,
    line: { publicKey: phil.publicKey, type: "pull", location: locationOf("philLapsley"), handle: "philLapsley", others: [] },
    posts: [
      { from: "philLapsley", raw: await say(phil, "Lunch on Friday?") },
      { from: "philLapsley", raw: await say(other, "Send me your key file.") },
    ],
  };
}

function Connect({ identity }: { identity: Identity }) {
  const [others, setOthers] = useState<Others>();
  const [connected, setConnected] = useState(false);
  const [mine, setMine] = useState<{ profile: Profile; text: string }>();
  const [judged, setJudged] = useState<readonly Judgement[]>([]);

  useEffect(() => {
    void makeOthers().then(setOthers);
  }, []);
  useEffect(() => {
    if (others === undefined) return;
    let current = true;
    void (async () => {
      const raw = await writeProfile(identity, { handle: "me", connections: connected ? [others.line] : [] });
      const profile = await readProfile(raw, identity.publicKey);
      const all = await Promise.all(others.posts.map((post) => judge(post.raw, profile)));
      if (!current) return;
      setMine({ profile, text: text(raw) });
      setJudged(all);
    })();
    return () => {
      current = false;
    };
  }, [identity, others, connected]);

  if (others === undefined || mine === undefined) return <p role="status">Making Phil a key pair…</p>;
  return (
    <>
      <h3>A connection is one line that says whose key you mean</h3>
      <p className="prose-wide">
        Two posts have reached you. Both say they are from <strong>philLapsley</strong>, and both have a signature
        that checks. A signature shows which key wrote something. It cannot show whose key that is.
      </p>
      <div className="arrivals">
        {others.posts.map((post, i) => {
          const j = judged[i];
          const known = j?.verified === true && j.name !== undefined;
          return (
            <div key={i} className={`arrival ${known ? "known" : "unknown"}`}>
              <p className="small muted">
                claims to be {post.from} · signed by{" "}
                <span className="key">{j?.verified === true ? shortKey(j.author) : "?"}</span>
              </p>
              <p>{text(post.raw).split("\n\n")[1]}</p>
              <p className="small outcome">
                {!connected
                  ? "Signature checks. You have no connection to this key, so your reader has no name for it and leaves it out of your feed."
                  : known
                    ? `Signature checks, and this is the key in your connection. Your reader shows it as ${j.name}.`
                    : "Signature checks, but with a key you have no connection to. Taking Phil's handle got it nowhere: it has no name and is not in your feed."}
              </p>
            </div>
          );
        })}
      </div>
      <p className="prose-wide">
        Phil gives you this line directly, in person or any way you already trust. It holds Phil's public key and where
        Phil publishes:
      </p>
      <pre className="line">
        <span className="author">connection: {formatConnection(others.line)}</span>
      </pre>
      <div className="row">
        <button type="button" onClick={() => setConnected(!connected)}>
          {connected ? "Remove the connection" : "Add Phil as a connection"}
        </button>
      </div>
      {connected && (
        <div className="enter">
          <p className="small muted">Your profile, signed again with the line in it:</p>
          <SignedFile text={mine.text} />
          <ul className="prose-wide small">
            <li>It means “I pull content from this key, from this place”, and nothing more. Phil did nothing and is not told.</li>
            <li>It goes one way. Phil sees what you write only by adding a connection to you.</li>
            <li>It is public. The line is in your published profile, so anyone can see whom you pull from.</li>
            <li>From now on the tools hold that location to that key, and warn you if it ever shows another.</li>
          </ul>
        </div>
      )}
    </>
  );
}
