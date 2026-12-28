<template>
  <section class="device" :aria-label="name">
    <h2>{{ name }}</h2>
    
    <template v-if="screen === 'list'">
      <ul>
        <li v-for="goal of goals" :key="goal.id">
          <button @click="edit(goal.id)">
            <span>{{ goal.name }}</span>
            <span>${{ goal.targetAmount.toLocaleString("en-US") }}</span>
          </button>
        </li>
      </ul>
      <p v-if="message" class="saved" role="status">{{ message }}</p>
      <div class="actions">
        <button @click="edit(undefined)">New goal</button>
        <button @click="showList()">Refresh</button>
      </div>
    </template>
    
    <GoalForm
      v-else
      :key="String(id)"
      :id="id"
      accountID="3"
      @saved="showList(`Saved “${$event.name}”.`)"
      @cancel="showList()"
    />
  </section>
</template>

<script setup>
  import { provide, ref } from "vue";
  import { Goal } from "#/examples/goal/goal.js";
  import GoalForm from "../GoalForm.vue";
  
  const props = defineProps({ name: String, repository: Object });
  provide("repository", props.repository);
  
  const goals = ref([]);
  const screen = ref("list");
  const id = ref(undefined);
  const message = ref("");
  
  showList();
  
  async function showList(text = "") {
    message.value = text;
    screen.value = "list";
    goals.value = await props.repository.list(Goal);
  }
  
  function edit(chosen) {
    id.value = chosen;
    screen.value = "form";
  }
</script>
