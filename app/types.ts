/**
 * The JSON the local app's API returns. Shared by the server and the front
 * end, so it imports types only, never Node code.
 */
import type {
  Check,
  Connections,
  ConnectionView,
  Feed,
  Found,
  FoundConnections,
  GitMode,
  ItemView,
  MissingView,
  PublishState,
  Reacted,
  ReactionView,
  Shell,
  Signed,
  Status,
  ThreadView,
  Troubleshooting,
} from "../src/views.ts";

export type {
  Check,
  Connections,
  ConnectionView,
  Feed,
  Found,
  FoundConnections,
  GitMode,
  ItemView,
  MissingView,
  PublishState,
  Reacted,
  ReactionView,
  Shell,
  Signed,
  Status,
  ThreadView,
  Troubleshooting,
};

export interface ApiError {
  readonly error: string;
}
