import type { Task } from './tasks';

// The tasks of the hands-on test, for loaders only: a page gets those of its paper, once it asks for one.
const banks = import.meta.glob<{ tasks: Task[] }>('./tasks/*.json', { eager: true, import: 'default' });
export const getPublishedTasks = (): Task[] => Object.values(banks).flatMap(bank => bank.tasks).filter(task => task.published);
