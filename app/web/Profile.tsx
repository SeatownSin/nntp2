/** The profile page: who you are, and before that the steps that set you up. */
import { useState } from "react";
import { formatConnectionLine } from "../../src/connectionline.ts";
import type { Status } from "../types.ts";
import { ErrorText, when } from "./common.tsx";
import { useInit, useKeygen, useSetProfile, useStatus } from "./queries.ts";
import { useAskBeforePublishing } from "./useAskBeforePublishing.ts";
import { PAGES } from "./usePage.ts";

/** Your profile, and the form that changes it. */
export function Profile({ status }: { status: Status }) {
  const profile = status.profile!;
  const [editing, setEditing] = useState(false);
  const close = () => setEditing(false);
  const [ask, setAsk] = useAskBeforePublishing();
  return (
    <>
      <p className="small">
        <a href={PAGES.feed}>Back to the feed</a>
      </p>
      <section className="card">
        {editing ? (
          <>
            <h2>Edit your profile</h2>
            <ProfileForm handle={profile.handle} bio={profile.bio} onClose={close} />
          </>
        ) : (
          <>
            <div className="row spread">
              <h2>{profile.handle ?? "(no handle)"}</h2>
              <button className="secondary" onClick={() => setEditing(true)}>
                Edit
              </button>
            </div>
            {profile.bio && <p>{profile.bio}</p>}
            <dl className="small">
              <dt>Public key</dt>
              <dd>
                <code>{profile.publicKey}</code>
              </dd>
              <dt>Profile signed</dt>
              <dd>{when(profile.updated)}</dd>
              <dt>Content repository</dt>
              <dd>
                <code>{status.meDir}</code>
              </dd>
            </dl>
            <CopyMyInfo status={status} />
            <label className="check small">
              <input type="checkbox" checked={ask} onChange={(e) => setAsk(e.target.checked)} />
              Ask before publishing, and show what will be published.
            </label>
          </>
        )}
      </section>
    </>
  );
}

/**
 * A button that copies the `connection` line for you, as it will stand in the
 * profile of someone who adds you.
 */
function CopyMyInfo({ status }: { status: Status }) {
  const [result, setResult] = useState<"copied" | "failed">();
  const { location } = status;
  const { publicKey, handle } = status.profile!;
  if (location === undefined) {
    return (
      <p className="muted small">
        Your content repository has no <code>origin</code>, so no one can add you as a connection yet.
      </p>
    );
  }
  const line = formatConnectionLine({
    publicKey,
    type: "pull",
    location,
    ...(handle === undefined ? {} : { handle }),
    others: [],
  });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(line);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  };
  return (
    <div className="copy-info">
      <button className="secondary small" onClick={() => void copy()}>
        Copy my connection info
      </button>
      <div role="status" className="small">
        {result === "copied" && (
          <p className="muted">
            Copied. Send it to someone who wants to read you. They paste it into "Add connection" in their app. It works
            once your profile is published.
          </p>
        )}
        {result === "failed" && (
          <>
            <p>The browser did not allow the copy. This is the line to send:</p>
            <pre>{line}</pre>
          </>
        )}
      </div>
    </div>
  );
}

/** The first setup step that is not done yet. */
export function Setup({ status }: { status: Status }) {
  if (status.stage === "no-repo") return <NoRepo status={status} />;
  if (status.stage === "no-key") return <NoKey status={status} />;
  return (
    <section className="card">
      <Steps at={2} />
      <h2>Make your profile</h2>
      <ProfileForm />
    </section>
  );
}

function Steps({ at }: { at: number }) {
  const names = ["Content repository", "Key", "Profile"];
  return (
    <ol className="steps">
      {names.map((n, i) => (
        <li key={n} className={i < at ? "done" : i === at ? "now" : ""}>
          {n}
        </li>
      ))}
    </ol>
  );
}

function NoRepo({ status }: { status: Status }) {
  const [location, setLocation] = useState("");
  const init = useInit();
  return (
    <section className="card">
      <Steps at={0} />
      <h2>Clone your content repository</h2>
      <p>
        Your content lives in a git repository of your own, separate from this code. Create an empty public repository
        on GitHub named <code>&lt;handle&gt;-nntp2</code>, then paste its git URL here:
      </p>
      <p className="muted small">
        Publishing needs git on this computer to be signed in to GitHub: with SSH, with <code>gh auth login</code>, or
        with a token in <code>.env</code>. <code>.env.example</code> says how to make one.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          init.mutate(location);
        }}
      >
        <label>
          Git URL
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="git@github.com:<you>/<handle>-nntp2.git"
            required
          />
        </label>
        <ErrorText error={init.error} />
        <div className="row">
          <button type="submit" disabled={init.isPending}>
            {init.isPending ? "Cloning…" : "Clone"}
          </button>
        </div>
      </form>
      <h3>Or clone it yourself</h3>
      <pre>{`cd ${parent(status.meDir)}\ngit clone git@github.com:<you>/<handle>-nntp2.git ${base(status.meDir)}`}</pre>
      <CheckAgain />
    </section>
  );
}

/** Looks at the disk again, after the user did a step by hand. */
function CheckAgain() {
  const { refetch, isFetching } = useStatus();
  return (
    <button className="secondary" onClick={() => void refetch()} disabled={isFetching}>
      Check again
    </button>
  );
}

function NoKey({ status }: { status: Status }) {
  const keygen = useKeygen();
  return (
    <section className="card">
      <Steps at={1} />
      <h2>Set up your key</h2>
      <p>
        Your key is your identity. There is no account and no password reset: if the key is lost, the identity is lost
        with it.
      </p>
      <div className="choices">
        <div>
          <h3>Create a new identity</h3>
          <p>Makes a new key in your content repository. Git is set to ignore it, so it is never published.</p>
          <ErrorText error={keygen.error} />
          <button onClick={() => keygen.mutate()} disabled={keygen.isPending}>
            Create a new identity
          </button>
        </div>
        <div>
          <h3>I already have a key</h3>
          <p>Copy your backed-up key file into place, then check again. The key never passes through this page.</p>
          <pre>{`cd ${parent(status.keyFile)}\ncp <your backup> ${base(status.keyFile)}\nchmod 600 ${base(status.keyFile)}`}</pre>
          <CheckAgain />
        </div>
      </div>
    </section>
  );
}

/** The form for your handle and bio. `onClose`, once there is a profile to go back to, adds "Cancel". */
function ProfileForm(props: { handle?: string | undefined; bio?: string; onClose?: () => void }) {
  const { onClose } = props;
  const [handle, setHandle] = useState(props.handle ?? "");
  const [bio, setBio] = useState(props.bio ?? "");
  const save = useSetProfile();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ handle, bio }, { onSuccess: () => onClose?.() });
      }}
    >
      <label>
        Handle
        <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="facetcounter-test" required />
      </label>
      <p className="muted small">What you call yourself. It proves nothing: anyone can pick any handle.</p>
      <label>
        About you
        <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} />
      </label>
      <p className="muted small">Saved to your content repository. Nothing is published until you press "Publish".</p>
      <ErrorText error={save.error} />
      <div className="row end">
        {onClose && (
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
        )}
        <button type="submit" disabled={save.isPending}>
          Sign and save
        </button>
      </div>
    </form>
  );
}

/** The directory a path is in. */
export function parent(p: string): string {
  return p.slice(0, p.lastIndexOf("/")) || "/";
}

/** The last name in a path. */
export function base(p: string): string {
  return p.slice(p.lastIndexOf("/") + 1);
}
