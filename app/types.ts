/**
 * The JSON the local app's API returns. Shared by the server and the front
 * end, so it imports types only, never Node code.
 */
import type {
  AppState,
  Change,
  Check,
  Connections,
  ConnectionView,
  Feed,
  Found,
  FoundConnections,
  ItemView,
  MissingView,
  PrivateView,
  PublishState,
  Reacted,
  ReactionView,
  ReaderView,
  Removable,
  ServerState,
  Shell,
  Signed,
  Status,
  ThreadView,
  Troubleshooting,
  UpdateView,
} from "../src/views.ts";

export type {
  AppState,
  Change,
  Check,
  Connections,
  ConnectionView,
  Feed,
  Found,
  FoundConnections,
  ItemView,
  MissingView,
  PrivateView,
  PublishState,
  Reacted,
  ReactionView,
  ReaderView,
  Removable,
  ServerState,
  Shell,
  Signed,
  Status,
  ThreadView,
  Troubleshooting,
  UpdateView,
};

export interface ApiError {
  readonly error: string;
}
