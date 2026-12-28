<template>
  <header>
    <h1>One goal, two devices</h1>
    <p>
      Both devices use the same form. The goals are made up, and they go back
      to the start when the page reloads.
    </p>
  </header>
  
  <main>
    <DemoDevice name="Laptop" :repository="laptop" />
    <DemoDevice name="Phone" :repository="phone" />
  </main>
  
  <section class="tries">
    <h2>Things to try</h2>
    <ol>
      <li>
        <strong>Leave something wrong.</strong> Clear the name, and save.
      </li>
      <li>
        <strong>Change it in two places.</strong> Open Boat on both. Save a new
        amount on the phone, and then a new name on the laptop.
      </li>
      <li>
        <strong>Lose the connection.</strong> Turn this on, save a change, and
        then save it again.
        <label class="switch">
          <input
            id="lose-reply"
            type="checkbox"
            v-model="network.losesNextReply"
          />
          Lose the next reply
        </label>
      </li>
    </ol>
  </section>
  
  <section class="log">
    <h2>What went over the network</h2>
    <p v-if="network.log.length === 0">Nothing yet.</p>
    <details v-for="(entry, index) of recent" :key="network.log.length - index">
      <summary>
        <strong>{{ entry.name }}</strong> {{ describe(entry) }}
      </summary>
      <pre>{{ JSON.stringify(entry.sent, null, 2) }}</pre>
      <pre>{{ JSON.stringify(entry.received, null, 2) }}</pre>
    </details>
  </section>
</template>

<script setup>
  import { computed } from "vue";
  import DemoDevice from "./DemoDevice.vue";
  import { createDevice, network } from "./server.js";
  
  const laptop = createDevice("Laptop");
  const phone = createDevice("Phone");
  
  // Lists are left out, because they only fill the screen.
  const recent = computed(() => {
    return network.log
      .filter(({ sent }) => sent.path[1] !== "list")
      .slice(0, 8);
  });
  
  function describe({ sent, received }) {
    const action = {
      get: "asked for a goal", create: "sent a new goal",
      update: "sent a change", delete: "deleted a goal",
    }[sent.path[1]];
    if (received === null) return `${action}…`;
    if (received === "lost") return `${action}, and the reply was lost`;
    if (received.ok) return `${action}, and it worked`;
    return `${action}, and was refused: ${received.error.message}`;
  }
</script>
