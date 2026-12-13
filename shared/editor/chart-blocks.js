import { Fragment, Slice } from '@tiptap/pm/model'
import { chartSettings, chartSourceId, chartSources } from './table-chart.js'

export const hasTableChart = (doc, table) => {
	if (table.chartType) return true
	if (!table.chartSource) return false
	let found = false
	doc.descendants((node) => {
		if (node.type.name === 'chart' && node.attrs.chartSource === table.chartSource) found = true
		return !found
	})
	return found
}

export const placeTableChart = (tr, tablePosition, target, chartType) => {
	const table = tr.doc.nodeAt(tablePosition)
	if (table?.type.name !== 'table') return false
	const chartSource = chartSourceId(table.attrs.chartSource) || crypto.randomUUID()
	const settings = chartSettings(table.attrs)
	const chart = tr.doc.type.schema.nodes.chart.create({ ...settings, chartSource, chartType })
	const steps = tr.steps.length
	if (!table.attrs.chartSource || table.attrs.chartType) {
		const reset = chartSettings(table.type.defaultAttrs)
		tr.setNodeMarkup(tablePosition, undefined, { ...table.attrs, ...reset, chartSource })
	}
	tr.insert(tr.mapping.slice(steps).map(target), chart)
	return true
}

export const insertTableChart = (tr, chartType) => {
	const { $anchorCell = tr.selection.$from } = tr.selection
	for (let depth = $anchorCell.depth; depth > 0; depth--) {
		const node = $anchorCell.node(depth)
		if (node.type.name !== 'table') continue
		if (hasTableChart(tr.doc, node.attrs)) return false
		return placeTableChart(tr, $anchorCell.before(depth), $anchorCell.after(1), chartType)
	}
	const table = $anchorCell.nodeAfter
	if (table?.type.name !== 'table' || hasTableChart(tr.doc, table.attrs)) return false
	const target = $anchorCell.depth ? $anchorCell.after(1) : $anchorCell.pos + table.nodeSize
	return placeTableChart(tr, $anchorCell.pos, target, chartType)
}

export const relinkPastedCharts = (slice, view) => {
	const existing = chartSources(view.state.doc)
	const replacements = new Map()
	slice.content.descendants((node) => {
		if (node.type.name === 'table' && existing.has(node.attrs.chartSource))
			replacements.set(node.attrs.chartSource, crypto.randomUUID())
	})
	if (!replacements.size) return slice
	const copy = (fragment) => {
		const nodes = []
		fragment.forEach((node) => {
			const chartSource = replacements.get(node.attrs.chartSource)
			if (chartSource && ['table', 'chart'].includes(node.type.name))
				nodes.push(node.type.create({ ...node.attrs, chartSource }, copy(node.content), node.marks))
			else nodes.push(node.isLeaf ? node : node.copy(copy(node.content)))
		})
		return Fragment.fromArray(nodes)
	}
	return new Slice(copy(slice.content), slice.openStart, slice.openEnd)
}

export const isMovableDocumentBlock = (node) => ['paragraph', 'heading', 'chart'].includes(node?.type.name)
