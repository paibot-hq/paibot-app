import type { Topology } from './device.ts';

// What must hold for a task to count as done, looked at after each line the learner types on any device. Every condition given must
// hold; those that try something (ping, tcp, name, show) do so on a copy of the network.
export interface NetCheck {
  // [from, to]: whether an echo request is answered. `ok: false` when it must not be.
  ping?: [string, string]; tcp?: [string, string, number]; ok?: false;
  // The configuration of a device: its lines, or those of a section ("interface GigabitEthernet0/0/0"), fit these regular expressions.
  config?: string; in?: string;
  // What a show command prints (typed as an administrator), or a computer's command.
  on?: string; show?: string; has?: string; not?: string;
  // The command was typed, as the device understood it (cut-short words are written out): a regular expression.
  ran?: string;
  // The configuration that runs is the one saved.
  saved?: string;
}
export interface NetTask {
  ask: string; hint: string;
  // The model answer: [device, line, line, ...], one list for each device in turn. A line that answers a question starts with "> ".
  answer: string[][];
  check: NetCheck | NetCheck[];
  done: string;
}
export interface NetLab {
  title: string; intro?: string;
  // A name in the item's `topologies`, or the topology itself.
  topology: string | Topology;
  // The device whose console is open at first; configuration typed before the learner starts, by device ("!exec clear ..." runs a command).
  start?: string; setup?: Record<string, string>;
  tasks: NetTask[];
}
export interface NetLabs { topologies?: Record<string, Topology>; demos: Record<string, NetLab>; drill?: NetLab }
