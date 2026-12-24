<template>
  <section v-if="savedOrder" class="mx-10 my-4" aria-label="Sammlungen">
    <button
      v-if="!editing"
      ref="openButton"
      type="button"
      class="order-button"
      :disabled="savedOrder.length < 2"
      @click="startEditing"
    >
      Sammlungen verschieben
    </button>
    <div v-else class="max-w-xl rounded border border-white/30 p-4">
      <h2 ref="heading" tabindex="-1" class="mb-3 text-lg font-bold">
        Sammlungen verschieben
      </h2>
      <ol class="mb-4 list-decimal space-y-2 pl-6">
        <li
          v-for="(collection, index) in draftOrder"
          :key="collection.documentId"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span>{{ collection.title }}</span>
            <div class="flex gap-2">
              <button
                type="button"
                class="order-button"
                :aria-label="`${collection.title}: Nach oben`"
                :aria-disabled="saving || index === 0"
                @click="move(index, -1)"
              >
                Nach oben
              </button>
              <button
                type="button"
                class="order-button"
                :aria-label="`${collection.title}: Nach unten`"
                :aria-disabled="saving || index === draftOrder.length - 1"
                @click="move(index, 1)"
              >
                Nach unten
              </button>
            </div>
          </div>
        </li>
      </ol>
      <p v-if="error" class="mb-3" role="alert">{{ error }}</p>
      <div class="flex flex-wrap gap-2">
        <button
          v-if="conflict"
          type="button"
          class="order-button"
          :disabled="saving"
          @click="refreshOrder"
        >
          Neu laden
        </button>
        <button
          v-else
          type="button"
          class="order-button"
          :disabled="saving || !changed"
          @click="saveOrder"
        >
          {{ saving ? 'Wird gespeichert …' : 'Speichern' }}
        </button>
        <button
          type="button"
          class="order-button"
          :disabled="saving"
          @click="closeEditor"
        >
          Abbrechen
        </button>
      </div>
    </div>
    <p v-if="notice" class="mt-2" role="status">{{ notice }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import type { Collection } from '@/models/types';
import { strapi, StrapiError } from '@/util/api';

type OrderEntry = Pick<Collection, 'documentId' | 'title'>;

const emit = defineEmits<{ orderChanged: [] }>();
const path = '/collection-order';
const savedOrder = ref<OrderEntry[]>();
const draftOrder = ref<OrderEntry[]>([]);
const editing = ref(false);
const saving = ref(false);
const conflict = ref(false);
const error = ref('');
const notice = ref('');
const openButton = ref<HTMLButtonElement>();
const heading = ref<HTMLHeadingElement>();

const changed = computed(() =>
  draftOrder.value.some(
    (collection, index) =>
      collection.documentId !== savedOrder.value?.[index]?.documentId,
  ),
);

async function loadOrder() {
  const response = await strapi.request<{ data: OrderEntry[] }>('GET', path);
  savedOrder.value = response.data;
}

onMounted(async () => {
  try {
    await loadOrder();
  } catch {
    // The CMS only makes this action available to editors.
  }
});

async function startEditing() {
  draftOrder.value = [...(savedOrder.value ?? [])];
  notice.value = '';
  error.value = conflict.value ? 'Die Reihenfolge wurde geändert.' : '';
  editing.value = true;
  await nextTick();
  heading.value?.focus();
}

async function closeEditor() {
  editing.value = false;
  await nextTick();
  openButton.value?.focus();
}

function move(index: number, offset: number) {
  const next = index + offset;
  const order = draftOrder.value;
  if (saving.value || next < 0 || next >= order.length) return;
  [order[index], order[next]] = [order[next], order[index]];
}

async function refreshOrder() {
  saving.value = true;
  try {
    await loadOrder();
    conflict.value = false;
    await startEditing();
    emit('orderChanged');
  } catch (failure) {
    if (failure instanceof StrapiError && failure.error.status === 403) {
      savedOrder.value = undefined;
    }
    error.value = 'Die Reihenfolge konnte nicht geladen werden.';
  } finally {
    saving.value = false;
  }
}

async function saveOrder() {
  if (!savedOrder.value || !changed.value || saving.value || conflict.value) {
    return;
  }

  saving.value = true;
  error.value = '';
  try {
    await strapi.request('PUT', path, {
      data: {
        data: {
          expectedOrder: savedOrder.value.map(({ documentId }) => documentId),
          order: draftOrder.value.map(({ documentId }) => documentId),
        },
      },
    });
    savedOrder.value = [...draftOrder.value];
    notice.value = 'Reihenfolge gespeichert.';
    emit('orderChanged');
    await closeEditor();
  } catch (failure) {
    const status = failure instanceof StrapiError ? failure.error.status : null;
    conflict.value = status === 409;
    error.value = conflict.value
      ? 'Die Reihenfolge wurde geändert.'
      : 'Die Reihenfolge konnte nicht gespeichert werden.';
    if (status === 403) savedOrder.value = undefined;
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.order-button {
  border: 1px solid currentColor;
  border-radius: 0.25rem;
  padding: 0.25rem 0.75rem;
}

.order-button:disabled,
.order-button[aria-disabled='true'] {
  opacity: 0.5;
}
</style>
