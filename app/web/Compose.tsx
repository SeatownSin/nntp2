import { MAX_IMAGES } from "../../src/image.ts";
import { ErrorText } from "./common.tsx";
import { AddImage, Chosen } from "./Images.tsx";
import { ChooseReaders } from "./Readers.tsx";
import { useCompose } from "./useCompose.ts";

/** The box that writes a post. `onPosted` is called once it is saved. */
export function Compose({ onPosted }: { onPosted: () => void }) {
  const { title, setTitle, text, setText, images, readers, ...post } = useCompose(onPosted);
  return (
    <form
      className="card compose"
      data-testid="compose"
      onSubmit={(e) => {
        e.preventDefault();
        post.send();
      }}
    >
      <input
        aria-label="Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Title (optional)"
      />
      <textarea
        aria-label="Post"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        placeholder="Write a post. Markdown works."
      />
      {images.map((image) => (
        <Chosen key={image.id} image={image} onChange={post.changeImage} onRemove={() => post.dropImage(image.id)} />
      ))}
      <ChooseReaders readers={readers} />
      <div role="status">
        {post.privateImages && (
          <p className="warning small">A private post cannot have images yet. Remove them, or make it public.</p>
        )}
      </div>
      <ErrorText error={post.error} />
      <div className="row">
        <button type="submit" disabled={!post.canSend}>
          Post
        </button>
        {images.length < MAX_IMAGES && !readers.isPrivate && <AddImage onAdd={post.addImage} />}
        <span className="muted small">Signed and saved. Nothing is published until you press "Publish".</span>
      </div>
    </form>
  );
}
