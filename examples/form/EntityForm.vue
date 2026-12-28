<!--
  Creates or edits any entity. With an `id`, it gets the entity to edit. Without
  one, it starts a new one from `start`. It emits "saved" and "cancel".
-->
<template>
  <form v-if="form.entity" @submit.prevent="form.save()" novalidate>
    <slot :entity="form.entity" />
    
    <p v-if="form.notice" class="notice" role="alert">{{ form.notice }}</p>
    
    <div class="actions">
      <button type="submit" :disabled="form.isSaving">
        {{ form.isSaving ? "Saving…" : "Save" }}
      </button>
      <button type="button" @click="emit('cancel')">Cancel</button>
    </div>
  </form>
  
  <p v-else-if="form.notice" class="notice" role="alert">{{ form.notice }}</p>
  <p v-else>Loading…</p>
</template>

<script setup>
  import { inject, provide } from "vue";
  import { useEntityForm } from "./use-entity-form.js";
  
  const props = defineProps({
    model: { type: Function, required: true },
    id: String,
    start: Object,
  });
  
  const emit = defineEmits(["saved", "cancel"]);
  
  const form = useEntityForm({
    repository: inject("repository"),
    Model: props.model,
    id: props.id,
    start: props.start,
    whenSaved: (entity) => emit("saved", entity),
  });
  
  provide("form", form);
</script>
