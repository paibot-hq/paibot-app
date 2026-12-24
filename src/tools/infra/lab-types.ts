import type { Line } from './shell/driver.ts';

// When a task counts as done, looked at after each line the learner types. Every field given must hold.
export interface LabCheck {
  // A test run by root on a copy of the computer (`on`, pc01 when left out): done when it exits 0.
  state?: string; on?: string;
  // A test run in a copy of the learner's own shell, for its variables, aliases, directory.
  shell?: string;
  // The line printed what the model answer's last line prints.
  out?: true;
  // The line fits this regular expression and succeeded (with `fails`, whatever its status), for what leaves no trace: man, history.
  ran?: string; fails?: true;
}
export interface LabTask {
  ask: string;
  hint: string;
  // The model answer: command lines, with what is typed at their prompts.
  answer: string | Line | (string | Line)[];
  check: LabCheck;
  // What just happened, told when the task is done.
  done: string;
}
export interface Lab {
  title: string;
  intro?: string;
  // pc01: Ubuntu 24.04. server01: AlmaLinux 9. The others: a node, where `cluster` brings their computers.
  machine?: 'pc01' | 'server01' | 'cp01' | 'node01' | 'node02';
  user?: string; cwd?: string; login?: boolean;
  // kubectl and a cluster behind the computer (./kube). 'nodes': with the computers cp01, node01 and node02 too, reached by ssh. 'bare': these three with no
  // cluster on them yet, nothing prepared, for kubeadm. 'old': as 'nodes', at the version before (v1.36), for an upgrade.
  cluster?: true | 'nodes' | 'bare' | 'old';
  // Run by root before the learner starts: a script, or one for each computer.
  setup?: string | Record<string, string>;
  tasks: LabTask[];
  // Shows buttons that let the practice clock run ahead (cron, timers, logs).
  clock?: true;
  // What may differ from the real Ubuntu's output (regular expressions), and why a lab is not tried there at all
  // (scripts/infra/verify.mjs --real).
  ignore?: string[];
  unreal?: string;
}
// The labs of an item: those its lesson's steps show, by name, and the one before the practice sets.
export interface ItemLabs { demos: Record<string, Lab>; drill?: Lab }
