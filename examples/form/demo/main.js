import { createApp } from "vue";
import Demo from "./Demo.vue";
import { addSampleGoals } from "./server.js";

await addSampleGoals();
createApp(Demo).mount("#app");
