<template>
	<AppPopover :id="id" :title="t('chartSettings')" :anchor="() => menu.anchor" :width="320" compact @close="emit('close')">
		<div class="grid gap-2">
			<div v-for="field in fields" :key="field.key" class="grid grid-cols-2 items-center gap-3">
				<span>{{ t(field.key) }}</span>
				<AppSelect :model-value="field.value" :label="t(field.key)" :options="field.options" @change="field.change" />
			</div>
			<label class="flex items-center justify-between gap-3 py-1 has-disabled:opacity-50">
				{{ t('wrapText') }}
				<input type="checkbox" class="accent-(--accent)" :disabled="!placement.side" :checked="placement.wrap"
					@change="menu.set({ chartTextWrap: $event.target.checked })" />
			</label>
			<label class="flex cursor-pointer items-center justify-between gap-3 py-1">
				{{ t('chartShowLegend') }}
				<input type="checkbox" class="accent-(--accent)" :checked="menu.attrs.chartLegend !== false"
					@change="menu.set({ chartLegend: $event.target.checked })" />
			</label>
		</div>
		<template #actions>
			<AppButton compact class="mr-auto" :disabled="!placement.width || placement.width === 100" @click="menu.set({ chartWidth: null, chartAlign: null })">{{ t('chartFullWidth') }}</AppButton>
			<AppButton compact icon-only danger :aria-label="t('removeChart')" :title="t('removeChart')" @click="menu.remove">
				<LucideTrash2 class="size-4" aria-hidden="true" />
			</AppButton>
		</template>
	</AppPopover>
</template>

<script setup>
import { chartPlacement, chartWidth } from '../../../shared/editor/table-chart.js'

const props = defineProps({ menu: { type: Object, required: true } })
const emit = defineEmits(['close'])
const { t } = useI18n()
const id = useId()
const placement = computed(() => chartPlacement(props.menu.attrs))
const options = (choices) => choices.map(([value, label]) => ({ value, label: t(label) }))
const setPlacement = (side) => {
	const width = chartWidth(props.menu.attrs.chartWidth)
	props.menu.set(side
		? { chartAlign: side, chartWidth: width && width < 100 ? width : 50 }
		: { chartAlign: null })
}
const fields = computed(() => [
	{ key: 'chartType', value: props.menu.attrs.chartType, options: options([['bar', 'barChart'], ['line', 'lineChart']]), change: (chartType) => props.menu.set({ chartType }) },
	{ key: 'chartLabels', value: props.menu.attrs.chartLabels === 'row' ? 'row' : 'column', options: options([['column', 'chartFirstColumn'], ['row', 'chartFirstRow']]), change: (chartLabels) => props.menu.set({ chartLabels }) },
	{ key: 'chartAlign', value: placement.value.side || '', options: options([['', 'chartOwnLine'], ['left', 'alignleft'], ['right', 'alignright']]), change: setPlacement }
])
</script>
