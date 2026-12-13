/**
 * The picture at the top of the entry page: three people's folders, each
 * marked with its owner, and the feed your reader makes by combining them.
 */
import { type FormEvent, useEffect, useId, useState } from "react";
import type { Identity } from "../src/keys.ts";
import type { Feed, ThreadView } from "../src/views.ts";
import { erase, type FileView, filesOf, newMix, write } from "./mix.ts";
import { feedFrom, newIdentities, type World } from "./sim.ts";
import { HANDLES } from "./steps.ts";

const [ME, BRIAN, PHIL] = HANDLES;

interface Owner {
  readonly handle: string;
  readonly name: string;
  readonly whose: string;
  /** The class that gives this person a colour. */
  readonly tone: string;
}
const OWNERS: readonly Owner[] = [
  { handle: ME, name: "You", whose: "Your", tone: "you" },
  { handle: BRIAN, name: "Brian", whose: "Brian's", tone: "brian" },
  { handle: PHIL, name: "Phil", whose: "Phil's", tone: "phil" },
];
const ownerOf = (handle: string | undefined): Owner | undefined => OWNERS.find((o) => o.handle === handle);

interface Shown {
  readonly files: readonly (readonly FileView[])[];
  readonly feed: Feed;
}

const START =
  "Add a file to your folder, or delete one, and watch the feed. Brian's and Phil's files have no delete button, because they are not yours. Nor are the copies other people have made of your files: deleting does not reach those.";

async function shownIn(world: World): Promise<Shown> {
  const files = await Promise.all(HANDLES.map((handle) => filesOf(world, handle)));
  return { files, feed: await feedFrom(world, ME, [BRIAN, PHIL]) };
}

/** The picture as it first appears. */
async function firstMix(as: readonly Identity[]): Promise<{ world: World; shown: Shown }> {
  const world = await newMix(as, Date.now() - 3_600_000);
  return { world, shown: await shownIn(world) };
}

export function Mix() {
  const [identities, setIdentities] = useState<readonly Identity[]>();
  const [world, setWorld] = useState<World>();
  const [shown, setShown] = useState<Shown>();
  const [hot, setHot] = useState<string>();
  const [text, setText] = useState("");
  const [note, setNote] = useState(START);
  const [error, setError] = useState(false);
  const inputId = useId();

  async function read(of: World): Promise<void> {
    setShown(await shownIn(of));
  }

  async function begin(as: readonly Identity[]): Promise<void> {
    const first = await firstMix(as);
    setWorld(first.world);
    setShown(first.shown);
    setNote(START);
  }

  // WebCrypto is outside React: the keys are made once, when the picture appears.
  useEffect(() => {
    newIdentities(HANDLES)
      .then(async (made) => {
        const first = await firstMix(made);
        setIdentities(made);
        setWorld(first.world);
        setShown(first.shown);
      })
      .catch(() => setError(true));
  }, []);

  if (error) {
    return (
      <p role="alert">
        This picture makes real signed files in the page, and this browser cannot make the kind of key nntp2 uses,
        Ed25519. A current version of Chrome, Edge, Firefox or Safari can.
      </p>
    );
  }
  if (identities === undefined || world === undefined || shown === undefined)
    return <p role="status">Writing the files…</p>;

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (text.trim() === "") return;
    await write(world!, ME, text.trim());
    await read(world!);
    setText("");
    setNote(
      "Posting is adding a file to your folder. It shows in the feed of everyone who reads your folder. Nobody else's folder changed.",
    );
  }

  async function discard(file: FileView): Promise<void> {
    erase(world!, ME, file.id);
    setHot(undefined);
    await read(world!);
    setNote(
      file.replyTo === undefined
        ? "You deleted your file, and you asked nobody. A reply to it stays, because it is its author's file. So does any copy someone already made: you own your files, not their copies."
        : "You deleted your reply, and you asked nobody. The post it answered is untouched, because it is its author's file. Copies other people already made stay with them.",
    );
  }

  return (
    <div className="mix">
      <div className="folders">
        {OWNERS.map((owner, i) => (
          <article key={owner.handle} className={`folder tone-${owner.tone}`}>
            <header>
              <h3>{owner.whose} files</h3>
              <p>
                {owner.handle === ME
                  ? "You own this folder. Only you can change it."
                  : `${owner.name} owns this folder. Only ${owner.name} can change it.`}
              </p>
            </header>
            <ul className="sheets">
              {shown.files[i]!.map((file) => (
                <li
                  key={file.content}
                  className={hot === file.content ? "sheet lit" : "sheet"}
                  onMouseEnter={() => setHot(file.content)}
                  onMouseLeave={() => setHot(undefined)}
                >
                  <p className="path">
                    {file.path}
                    {owner.handle === ME && (
                      <button
                        type="button"
                        className="link"
                        aria-label={`Delete your file: ${file.text}`}
                        onClick={() => void discard(file)}
                      >
                        Delete
                      </button>
                    )}
                  </p>
                  <p>{file.text}</p>
                  {file.replyTo !== undefined && (
                    <p className="to">reply to {file.replyTo === ME ? "you" : ownerOf(file.replyTo)?.name}</p>
                  )}
                </li>
              ))}
            </ul>
            {owner.handle === ME && (
              <form onSubmit={(e) => void submit(e)}>
                <label htmlFor={inputId} className="unseen">
                  Write a post
                </label>
                <input
                  id={inputId}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write a post…"
                  maxLength={80}
                />
                <button type="submit" disabled={text.trim() === ""}>
                  Add to your folder
                </button>
              </form>
            )}
          </article>
        ))}
      </div>

      <div className="weave" aria-hidden="true">
        {OWNERS.map((owner) => (
          <span key={owner.handle} className={`tone-${owner.tone}`} />
        ))}
      </div>

      <article className="reader">
        <header>
          <h3>Your feed</h3>
          <p>Your reader copies the folders you choose and combines them, on your machine.</p>
        </header>
        <div className="threads">
          {shown.feed.threads.map((thread) => (
            <div className="thread" key={contentOf(thread)}>
              <Entry thread={thread} world={world} hot={hot} setHot={setHot} />
            </div>
          ))}
        </div>
      </article>

      <div className="caption">
        <p role="status">{note}</p>
        {note !== START && (
          <button type="button" className="link" onClick={() => void begin(identities)}>
            Start again
          </button>
        )}
      </div>
    </div>
  );
}

/** `<public key>/<contentid>` of what a thread starts with. An item's key also names its version. */
const contentOf = ({ item, missing }: ThreadView): string =>
  (item?.key ?? missing!.ref).split("/").slice(0, 2).join("/");

interface EntryProps {
  readonly thread: ThreadView;
  readonly world: World;
  readonly hot: string | undefined;
  readonly setHot: (content: string | undefined) => void;
}

function Entry({ thread, world, hot, setHot }: EntryProps) {
  const { item, missing } = thread;
  const content = contentOf(thread);
  const author = item?.author ?? missing!.author;
  const owner = ownerOf(world.people.find((p) => p.identity.publicKey === author)?.handle);
  return (
    <>
      <div
        className={`entry tone-${owner?.tone ?? "nobody"}${hot === content ? " lit" : ""}${item === undefined ? " gone" : ""}`}
        onMouseEnter={() => setHot(content)}
        onMouseLeave={() => setHot(undefined)}
      >
        {item === undefined ? (
          <p>{owner?.handle === ME ? "You deleted this file." : "This file is not here."}</p>
        ) : (
          <>
            <p className="by">
              <strong>{owner?.name}</strong>
              <span>from {owner?.handle === ME ? "your" : owner?.whose} files</span>
            </p>
            <p>{item.text}</p>
          </>
        )}
      </div>
      {thread.replies.length > 0 && (
        <div className="replies">
          {thread.replies.map((reply) => (
            <Entry key={contentOf(reply)} thread={reply} world={world} hot={hot} setHot={setHot} />
          ))}
        </div>
      )}
    </>
  );
}
