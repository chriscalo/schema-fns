// A pretend server for the demo. It keeps its records in memory, and everything
// between it and a device goes as text, the way that it would over a network.

import { reactive } from "vue";
import { Goal } from "#/examples/goal/goal.js";
import { createMemoryRecords } from "#/examples/layers/memory.js";
import { createOperations } from "#/examples/layers/operations.js";
import { Repository } from "#/examples/layers/repository.js";
import { createRPC, createServer } from "#/examples/layers/rpc.js";
import { today } from "../dates.js";

export const network = reactive({ losesNextReply: false, log: [] });

const receive = createServer({
  Goal: createOperations(Goal, createMemoryRecords(Goal), {
    beforeSave(goal) {
      goal.createdOn ??= today;
    },
  }),
});

export function createDevice(name) {
  const rpc = createRPC(async function send(text) {
    network.log.unshift({ name, sent: JSON.parse(text), received: null });
    const [ entry ] = network.log;
    await new Promise((resolve) => setTimeout(resolve, 350));
    const reply = await receive(text);
    if (network.losesNextReply && isSave(entry)) {
      network.losesNextReply = false;
      entry.received = "lost";
      throw new Error("The connection was lost.");
    }
    entry.received = JSON.parse(reply);
    return reply;
  });
  return new Repository({ models: { Goal }, source: rpc });
};

export async function addSampleGoals() {
  const repository = createDevice("sample");
  const samples = [
    { name: "Boat", targetAmount: 5000 },
    { name: "Trip to Lisbon", targetAmount: 3200 },
  ];
  for (const sample of samples) {
    await repository.save(new Goal({
      ...sample, accountID: "3", startDate: "2027-01-01",
      targetDate: "2027-12-31",
    }));
  }
  network.log = [];
};

function isSave({ sent }) {
  return ["create", "update"].includes(sent.path[1]);
}
