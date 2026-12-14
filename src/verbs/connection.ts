/** The user's connections, and the copies of their repositories. */
import {
  connect,
  ConnectError,
  type ConnectRequest,
  disconnect,
  DisconnectError,
  findConnections,
  listConnections,
  refreshConnections,
} from "../connections.ts";
import { gitAddress } from "../githubaddress.ts";
import { GitHubError } from "../github.ts";
import { dirName } from "../profile.ts";
import { troubleshoot } from "../troubleshoot.ts";
import type { Connections, Disconnected, FoundConnections, GitMode, Troubleshooting } from "../views.ts";
import { gitField, nothing, trimmedField } from "./input.ts";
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

export const connectionFind = defineVerb<{ who: string; git: GitMode }, FoundConnections>({
  thing: "connection",
  action: "find",
  changes: false,
  network: true,
  input(given) {
    const who = trimmedField(given, "who");
    if (who === undefined) throw new Refused("give a GitHub username, or the address of their repository");
    return { who, git: gitField(given) };
  },
  async run(paths, { who, git }) {
    const { profile } = await readyUser(paths);
    return refusing(findConnections(profile, who, paths.branch, git), ConnectError, GitHubError);
  },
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
    return {
      location: gitAddress(location),
      ...(alias === undefined ? {} : { alias }),
      ...(key === undefined ? {} : { key }),
      git: gitField(given),
    };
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

export const connectionPull = defineVerb<{ git: GitMode }, Connections>({
  thing: "connection",
  action: "pull",
  changes: true,
  input: (given) => ({ git: gitField(given) }),
  async run(paths, { git }) {
    const { profile } = await readyUser(paths);
    return refreshConnections(paths.connectionsDir, profile.connections, paths.branch, git);
  },
});

export const connectionTroubleshoot = defineVerb<{ who: string }, Troubleshooting>({
  thing: "connection",
  action: "troubleshoot",
  changes: false,
  network: true,
  input(given) {
    const who = trimmedField(given, "who");
    if (who === undefined) throw new Refused("give the name or the public key of a connection, or an address");
    return { who };
  },
  async run(paths, { who }) {
    const { profile } = await readyUser(paths);
    const connection = profile.connections.find(
      (c) => c.publicKey === who || dirName(c).toLowerCase() === who.toLowerCase(),
    );
    const location = connection?.location ?? gitAddress(who);
    if (connection === undefined && !/[/:]/.test(location)) {
      throw new Refused(`you have no connection called ${who}, and it is not an address`);
    }
    return troubleshoot(paths.connectionsDir, location, connection, paths.branch);
  },
});
