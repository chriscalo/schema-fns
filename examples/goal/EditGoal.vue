<template>
  <form @submit.prevent="form.submit()">
    <label>
      Name
      <input v-bind="form.input('name')" v-model="form.data.name" />
      <em>{{ form.error("name") }}</em>
    </label>
    
    <label>
      Target date
      <input v-bind="form.input('targetDate')" v-model="form.data.targetDate" />
      <em>{{ form.error("targetDate") }}</em>
    </label>
    
    <label>
      Target amount
      <input
        v-bind="form.input('targetAmount')"
        v-model.number="form.data.targetAmount"
      />
      <em>{{ form.error("targetAmount") }}</em>
    </label>
    
    <button :disabled="!form.isChanged">Save</button>
  </form>
</template>

<script setup>
  import { GoalModel } from "./goal-model.class.js";
  import { useModelForm } from "./use-model-form.js";
  
  const props = defineProps({ goal: Object, save: Function });
  
  const form = useModelForm({
    model: GoalModel,
    operation: "update",
    record: props.goal,
    submit: props.save,
  });
</script>
