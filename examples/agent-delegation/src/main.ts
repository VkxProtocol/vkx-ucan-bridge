import { runDemo } from './flow.ts';

console.log('SIMULATION: no blockchain, no Filecoin Pay, no real asset.\n');
for (const [step, outcome] of await runDemo(Math.floor(Date.now() / 1000))) {
  console.log(`${step.padEnd(40)} ${outcome}`);
}
