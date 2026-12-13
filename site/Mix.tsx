/**
 * The picture at the top of the entry page: three repositories of signed
 * files, and the feed your reader weaves from the ones you pull.
 */
import { type FormEvent, useEffect, useId, useState } from "react";
import type { Feed, ThreadView } from "../src/views.ts";
import { type FileView, filesOf, newMix, write } from "./mix.ts";
import { feedFrom, newIdentities, type World } from "./sim.ts";
import { HANDLES } from "./steps.ts";

const [ME, BRIAN, PHIL] = HANDLES;
/** What the picture calls each person, and the class that gives them a colour. */
const PEOPLE = [
  { handle: ME, name: "You", whose: "your", tone: "you" },
  { handle: BRIAN, name: "Brian", whose: "Brian's", tone: "brian" },
  { handle: PHIL, name: "Phil", whose: "Phil's", tone: "phil" },
] as const;
const toneOf = (handle: string | undefined): string => PEOPLE.find((p) => p.handle === handle)?.tone ?? "nobody";
const nameOf = (handle: string): string => PEOPLE.find((p) => p.handle === handle)?.name.toLowerCase() ?? handle;
const whoseOf = (handle: string): string => PEOPLE.find((p) => p.handle === handle)?.whose ?? handle;

interface Shown {
  readonly files: readonly (readonly FileView[])[];
  readonly feed: Feed;
}

const START = "Switch a repository off, write a post, or reply to one, and watch your feed.";

export function Mix() {
  const [world, setWorld] = useState<World>();
  const [pulling, setPulling] = useState<readonly string[]>([BRIAN, PHIL]);
  const [shown, setShown] = useState<Shown>();
  const [hot, setHot] = useState<string>();
  const [replyTo, setReplyTo] = useState<{ content: string; handle: string }>();
  const [text, setText] = useState("");
  const [note, setNote] = useState(START);
  const [error, setError] = useState(false);
  const inputId = useId();

  async function read(of: World, from: readonly string[]): Promise<void> {
    const files = await Promise.all(HANDLES.map((handle) => filesOf(of, handle)));
    setShown({ files, feed: await feedFrom(of, ME, from) });
  }

  // WebCrypto is outside React: the keys are made once, when the picture appears.
  useEffect(() => {
    newIdentities(HANDLES)
      .then((identities) => newMix(identities, Date.now() - 3_600_000))
      .then(async (made) => {
        setWorld(made);
        await read(made, [BRIAN, PHIL]);
      })
      .catch(() => setError(true));
  }, []);

  if (error) {
    return (
      <p role="alert">
        This picture makes real key pairs in the page, and this browser cannot make the kind nntp2 uses, Ed25519. A
        current version of Chrome, Edge, Firefox or Safari can.
      </p>
    );
  }
  if (world === undefined || shown === undefined) return <p role="status">Making three key pairs…</p>;

  function toggle(handle: string, name: string, on: boolean): void {
    const next = on ? [...pulling, handle] : pulling.filter((other) => other !== handle);
    setPulling(next);
    void read(world!, next);
    setNote(
      on
        ? `Your reader pulls ${name}'s repository again, checks each signature, and puts the files back where they belong in your feed.`
        : `You stopped pulling ${name}'s repository. Nothing of ${name}'s was deleted: it is still theirs, and still published. Replies to it stay in your feed, under a placeholder.`,
    );
  }

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (text.trim() === "") return;
    await write(world!, ME, text.trim(), replyTo?.content);
    await read(world!, pulling);
    setNote(
      replyTo === undefined
        ? "That is a new signed file in your repository. Nobody else's repository changed, and anyone who pulls yours will see it."
        : `Your reply is a file in your own repository that names ${whoseOf(replyTo.handle)} post. ${whoseOf(replyTo.handle)} repository did not change.`,
    );
    setText("");
    setReplyTo(undefined);
  }

  return (
    <div className="mix">
      <div className="repos">
        {PEOPLE.map((p, i) => {
          const on = p.handle === ME || pulling.includes(p.handle);
          return (
            <article key={p.handle} className={`repo tone-${p.tone}${on ? "" : " off"}`}>
              <header>
                <h3>{p.name}</h3>
                <span className="where">{p.handle}-nntp2 · a folder of signed files</span>
                {p.handle !== ME && (
                  <label className="switch">
                    <input type="checkbox" checked={on} onChange={(e) => toggle(p.handle, p.name, e.target.checked)} />
                    <span>{on ? "In your feed" : "Not pulled"}</span>
                  </label>
                )}
              </header>
              <ul className="files">
                {shown.files[i]!.map((file) => (
                  <li key={file.content}>
                    <FileChip file={file} hot={hot} setHot={setHot} />
                  </li>
                ))}
              </ul>
              {p.handle === ME && (
                <form className="write" onSubmit={(e) => void submit(e)}>
                  <label htmlFor={inputId}>
                    {replyTo === undefined ? "Add a file to your repository" : `Reply to ${whoseOf(replyTo.handle)} post`}
                  </label>
                  <div className="row">
                    <input id={inputId} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write something…" maxLength={120} />
                    <button type="submit" disabled={text.trim() === ""}>
                      {replyTo === undefined ? "Post" : "Reply"}
                    </button>
                    {replyTo !== undefined && (
                      <button type="button" className="secondary" onClick={() => setReplyTo(undefined)}>
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              )}
            </article>
          );
        })}
      </div>

      <div className="weave" aria-hidden="true">
        <span />
      </div>

      <article className="reader">
        <header>
          <h3>Your reader</h3>
          <span className="where">checks every signature, then interleaves</span>
        </header>
        <div className="threads">
          {shown.feed.threads.map((thread) => (
            <div className="thread" key={thread.item?.key ?? thread.missing?.ref}>
              <Entry
                thread={thread}
                world={world}
                hot={hot}
                setHot={setHot}
                onReply={(content, handle) => {
                  setReplyTo({ content, handle });
                  document.getElementById(inputId)?.focus();
                }}
              />
            </div>
          ))}
        </div>
      </article>

      <p className="caption" role="status">
        <span className="dot" aria-hidden="true" />
        {note}
      </p>
    </div>
  );
}

interface Hot {
  readonly hot: string | undefined;
  readonly setHot: (content: string | undefined) => void;
}

/** One file in a repository. Pointing at it lights up where it shows in the feed. */
function FileChip({ file, hot, setHot }: { file: FileView } & Hot) {
  const lights = file.kind === "reaction" ? file.about?.content : file.content;
  const lit = hot !== undefined && hot === lights;
  return (
    <button
      type="button"
      className={`file-chip${lit ? " lit" : ""}`}
      onMouseEnter={() => setHot(lights)}
      onMouseLeave={() => setHot(undefined)}
      onFocus={() => setHot(lights)}
      onBlur={() => setHot(undefined)}
    >
      <span className="kind">{file.kind}</span>
      <span className="label">{file.label}</span>
      {file.about !== undefined && <span className={`about tone-${toneOf(file.about.handle)}`}>→ {nameOf(file.about.handle)}</span>}
    </button>
  );
}

/** `<public key>/<contentid>` of an item's key, which also names its version. */
const contentOfKey = (key: string): string => key.split("/").slice(0, 2).join("/");

function Entry({ thread, world, hot, setHot, onReply }: { thread: ThreadView; world: World; onReply: (content: string, handle: string) => void } & Hot) {
  const { item, missing } = thread;
  const content = item === undefined ? missing!.ref : contentOfKey(item.key);
  const author = world.people.find((p) => p.identity.publicKey === (item?.author ?? missing!.author))?.handle;
  return (
    <>
      <div
        className={`entry tone-${toneOf(author)}${hot === content ? " lit" : ""}${item === undefined ? " gone" : ""}`}
        onMouseEnter={() => setHot(content)}
        onMouseLeave={() => setHot(undefined)}
      >
        <p className="by">
          {item !== undefined ? (
            <>
              <strong>{item.name ?? "someone"}</strong>
              {item.title !== undefined && <span className="title"> · {item.title}</span>}
            </>
          ) : (
            <span>Something that is not here: you do not pull its author.</span>
          )}
          {thread.reactions.map((r) => (
            <span key={r.emoji} className="count">
              {r.emoji} {r.count}
            </span>
          ))}
          {item !== undefined && author !== undefined && (
            <button type="button" className="link" onClick={() => onReply(content, author)}>
              Reply
            </button>
          )}
        </p>
        {item !== undefined && <p>{item.text}</p>}
      </div>
      {thread.replies.length > 0 && (
        <div className="replies">
          {thread.replies.map((reply) => (
            <Entry key={reply.item?.key ?? reply.missing?.ref} thread={reply} world={world} hot={hot} setHot={setHot} onReply={onReply} />
          ))}
        </div>
      )}
    </>
  );
}
