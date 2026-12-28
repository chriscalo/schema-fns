<template>
  <EntityForm
    :model="Goal"
    :id="id"
    :start="{ accountID, startDate: today, targetDate: oneYearFromToday }"
    v-slot="{ entity: goal }"
  >
    <h1>{{ id ? "Edit Goal" : "New Goal" }}</h1>
    
    <Field name="name" label="Name" />
    <Field name="startDate" label="Start date" />
    <Field name="targetDate" label="Target date" />
    <Field name="startAmount" label="Starting amount" />
    <Field name="targetAmount" label="Target amount" />
    
    <p>Left to save: ${{ goal.amountToSave.toFixed(2) }}</p>
  </EntityForm>
</template>

<script setup>
  import { Goal } from "#/examples/goal/goal.js";
  import { today, oneYearFromToday } from "./dates.js";
  import EntityForm from "./EntityForm.vue";
  import Field from "./Field.vue";
  
  defineProps({ id: String, accountID: String });
</script>
