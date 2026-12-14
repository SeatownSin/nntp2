/** The user's connections, and the copies of their repositories. */
import {
  connect,
  ConnectError,
  type ConnectRequest,
  disconnect,
  DisconnectError,
  listConnections,
  refreshConnections,
} from "../connections.ts";
import { dirName } from "../profile.ts";
import type { Connections, Disconnected } from "../views.ts";
import { nothing, trimmedField } from "./input.ts";
import { defineVerb, type Paths, readyUser, Refused, refusing } from "./verb.ts";

async function list(paths: Paths): Promise<Connections> {
  return listConnections(paths.connectionsDir, (await readyUser(paths)).profile.connections);
}

export const connectionList = defineVerb<void, Connections>({
  thing: "connection",
  action: "list",
  changes: false,
  input: nothing,
  run: list,
});

/** The new connection is the last in the list, as its line is in the profile. */
export const connectionCreate = defineVerb<ConnectRequest, Connections>({
  thing: "connection",
  action: "create",
  changes: true,
  input(given) {
    const location = trimmedField(given, "location");
    const alias = trimmedField(given, "alias");
    const key = trimmedField(given, "key");
    if (location === undefined) throw new Refused("give the location of their content repository");
    return { location, ...(alias === undefined ? {} : { alias }), ...(key === undefined ? {} : { key }) };
  },
  async run(paths, request) {
    const { identity } = await readyUser(paths);
    await refusing(connect(paths.meDir, identity, paths.connectionsDir, request, paths.branch), ConnectError);
    return list(paths);
  },
});

export const connectionRemove = defineVerb<{ name: string }, Disconnected>({
  thing: "connection",
  action: "remove",
  changes: true,
  input(given) {
    const name = trimmedField(given, "name");
    if (name === undefined) throw new Refused("give the name or the public key of the connection to remove");
    return { name };
  },
  async run(paths, { name }) {
    const { identity } = await readyUser(paths);
    const { connection, ...copy } = await refusing(
      disconnect(paths.meDir, identity, paths.connectionsDir, name),
      DisconnectError,
    );
    return {
      ...(await list(paths)),
      removed: { name: dirName(connection), publicKey: connection.publicKey, ...copy },
    };
  },
});

export const connectionPull = defineVerb<void, Connections>({
  thing: "connection",
  action: "pull",
  changes: true,
  input: nothing,
  async run(paths) {
    const { profile } = await readyUser(paths);
    return refreshConnections(paths.connectionsDir, profile.connections, paths.branch);
  },
});
