<!-- One field of the entity in an EntityForm. The model says the rest. -->
<template>
  <label>
    <span>{{ label }}</span>
    <input
      v-bind="form.inputFor(name)"
      v-model="value"
      :aria-invalid="Boolean(form.problemWith(name))"
    />
    <em v-if="form.problemWith(name)">{{ form.problemWith(name) }}</em>
  </label>
</template>

<script setup>
  import { computed, inject } from "vue";
  
  const props = defineProps({
    name: { type: String, required: true },
    label: { type: String, required: true },
  });
  
  const form = inject("form");
  form.labels[props.name] = props.label;
  
  const value = computed({
    get: () => form.entity[props.name],
    set: (typed) => form.type(props.name, typed),
  });
</script>
