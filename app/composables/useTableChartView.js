import { TableView, updateColumns } from '@tiptap/extension-table'
import { DOMSerializer } from '@tiptap/pm/model'
import { tableLayout } from '../../shared/editor/block-layout.js'
import { chartPlacement, chartSources, maxWrappedChartWidth, tableChartPlot } from '../../shared/editor/table-chart.js'

const chartBlocks = new WeakMap()
export const chartBlockAt = (element) => {
	const dom = element.closest?.('.notes-chart')
	const block = chartBlocks.get(dom)
	const position = block?.getPos()
	return Number.isInteger(position) ? { dom, position, attached: block.attached } : null
}

const mountChart = ({ widthOfContainer, t, locale, set, removeChart, placement, isEditable, chartMenu }) => {
	const chart = document.createElement('div')
	const plot = document.createElement('div')
	const empty = document.createElement('p')
	const trigger = document.createElement('button')
	const translate = []
	chart.className = 'notes-chart'
	chart.contentEditable = 'false'
	empty.className = 'notes-chart-empty'
	trigger.className = 'notes-chart-settings'
	trigger.type = 'button'
	trigger.textContent = '⋯'
	trigger.setAttribute('aria-haspopup', 'dialog')
	trigger.setAttribute('aria-expanded', 'false')
	translate.push(() => trigger.setAttribute('aria-label', t('chartSettings')))
	chart.append(trigger, plot, empty)
	let attrs
	trigger.addEventListener('click', () => {
		if (!isEditable()) return
		chartMenu.value = chartMenu.value?.anchor === trigger ? null : { anchor: trigger, attrs, set, remove: removeChart }
	})

	const paintSize = ({ width, height }) => {
		chart.style.width = width ? `${width}%` : ''
		chart.style.setProperty('--notes-chart-height', height ? `${height}px` : '')
	}
	const resizeWidth = (width) => Math.min(placement().wrap ? maxWrappedChartWidth : 100, Math.max(25, Math.round(width)))
	const resizeHeight = (height) => Math.min(900, Math.max(84, Math.round(height)))
	const visibleHeight = () => plot.querySelector('svg')?.getBoundingClientRect().height
	const saveSize = ({ width, height }) => set({ chartWidth: width < 100 ? width : null, chartHeight: height })
	for (const direction of ['left', 'right']) {
		const handle = document.createElement('button')
		handle.type = 'button'
		handle.className = `notes-chart-resize notes-chart-resize-${direction}`
		translate.push(() => handle.setAttribute('aria-label', t(direction === 'left' ? 'resizeChartLeft' : 'resizeChartRight')))
		let start = null
		handle.addEventListener('pointerdown', (event) => {
			if (!isEditable() || event.button !== 0 || start) return
			event.preventDefault()
			const available = widthOfContainer()
			const height = visibleHeight()
			if (!available || !height) return
			handle.setPointerCapture(event.pointerId)
			start = { id: event.pointerId, x: event.clientX, y: event.clientY, available, width: chart.getBoundingClientRect().width, height }
		})
		const movedSize = (event) => ({
			width: resizeWidth((start.width + (event.clientX - start.x) * (direction === 'left' ? -1 : 1)) / start.available * 100),
			height: resizeHeight(start.height + event.clientY - start.y)
		})
		handle.addEventListener('pointermove', (event) => {
			if (start?.id === event.pointerId) paintSize(movedSize(event))
		})
		handle.addEventListener('pointerup', (event) => {
			if (start?.id !== event.pointerId) return
			const size = movedSize(event)
			const changed = Math.hypot(event.clientX - start.x, event.clientY - start.y) > 1
			start = null
			if (changed) saveSize(size)
			paintSize(placement())
		})
		handle.addEventListener('lostpointercapture', () => {
			if (!start) return
			start = null
			paintSize(placement())
		})
		handle.addEventListener('keydown', (event) => {
			const horizontal = ['ArrowLeft', 'ArrowRight'].includes(event.key)
			if (!horizontal && !['ArrowUp', 'ArrowDown'].includes(event.key)) return
			const height = visibleHeight()
			if (!height) return
			event.preventDefault()
			const wider = (direction === 'right') === (event.key === 'ArrowRight')
			const width = placement().width || 100
			saveSize({
				width: horizontal ? resizeWidth(width + (wider ? 5 : -5)) : width,
				height: resizeHeight(height + (horizontal ? 0 : event.key === 'ArrowDown' ? 16 : -16))
			})
		})
		chart.append(handle)
	}

	let hasSource = true
	const paint = (next, previous, table, formerTable) => {
		hasSource = Boolean(table)
		if (attrs !== next.attrs) {
			attrs = next.attrs
			if (chartMenu.value?.anchor === trigger) chartMenu.value = { ...chartMenu.value, attrs }
		}
		const size = placement()
		if (size.side) chart.dataset.chartAlign = size.side
		else delete chart.dataset.chartAlign
		chart.toggleAttribute('data-wrap-text', size.wrap)
		paintSize(size)
		if (previous?.attrs.chartType === next.attrs.chartType && previous.attrs.chartLabels === next.attrs.chartLabels && previous.attrs.chartLegend === next.attrs.chartLegend && (table === formerTable || table && formerTable && table.content.eq(formerTable.content))) return
		const spec = table && tableChartPlot(table, next.attrs)
		plot.replaceChildren(...(spec ? [DOMSerializer.renderSpec(document, spec).dom] : []))
		empty.hidden = Boolean(spec)
		empty.textContent = t(table ? 'chartEmpty' : 'chartSourceMissing')
	}
	const refreshTranslation = () => {
		translate.forEach((update) => update())
		empty.textContent = t(hasSource ? 'chartEmpty' : 'chartSourceMissing')
	}
	const stopTranslation = watch(locale, refreshTranslation, { immediate: true })
	const stop = () => {
		if (chartMenu.value?.anchor === trigger) chartMenu.value = null
		stopTranslation()
	}
	return { dom: chart, paint, stop }
}

export const useTableChartViews = () => {
	const { t, locale } = useI18n()
	const chartMenu = shallowRef(null)
	const tableView = ({ editor, node, view, getPos, HTMLAttributes }, cellMinWidth) => {
		const table = new TableView(node, cellMinWidth, view, HTMLAttributes)
		const wrapper = document.createElement('div')
		wrapper.className = 'notes-chart-table'
		wrapper.append(table.dom)
		let chart
		const set = (attributes) => {
			if (!editor.isEditable) return
			const position = getPos()
			if (typeof position !== 'number') return
			const { state, dispatch } = view
			const current = state.doc.nodeAt(position)
			if (current?.type === node.type) dispatch(state.tr.setNodeMarkup(position, undefined, { ...current.attrs, ...attributes }))
		}
		const paint = (next, previous) => {
			for (const [name, value] of Object.entries(tableLayout(next.attrs))) {
				if (value === null) wrapper.removeAttribute(name)
				else wrapper.setAttribute(name, value)
			}
			if (['bar', 'line'].includes(next.attrs.chartType)) {
				if (!chart) {
					chart = mountChart({
						widthOfContainer: () => wrapper.clientWidth, t, locale, set, chartMenu,
						removeChart: () => set({ chartType: null, chartLabels: 'column', chartWidth: null, chartHeight: null, chartAlign: null, chartTextWrap: null, chartLegend: true }),
						placement: () => chartPlacement(table.node.attrs),
						isEditable: () => editor.isEditable
					})
					chartBlocks.set(chart.dom, { getPos, attached: true })
					wrapper.append(chart.dom)
				}
				chart.paint(next, previous, next, previous)
			} else if (chart) {
				const focused = chart.dom.contains(document.activeElement)
				chart.stop()
				chart.dom.remove()
				chart = null
				if (focused) view.focus()
			}
		}
		paint(node)
		return {
			dom: wrapper,
			contentDOM: table.contentDOM,
			update: (next) => {
				if (next.type !== table.node.type) return false
				const previous = table.node
				table.node = next
				updateColumns(next, table.colgroup, table.table, cellMinWidth)
				table.table.toggleAttribute('data-borderless', next.attrs.showBorders === false)
				paint(next, previous)
				return true
			},
			ignoreMutation: (mutation) => mutation.target === wrapper || chart?.dom.contains(mutation.target)
				? mutation.type !== 'selection' : table.ignoreMutation(mutation),
			stopEvent: (event) => Boolean(chart?.dom.contains(event.target)),
			destroy: () => chart?.stop()
		}
	}

	const chartView = ({ editor, node, view, getPos }) => {
		const change = (transform) => {
			if (!editor.isEditable) return
			const position = getPos()
			if (typeof position !== 'number') return
			const transaction = view.state.tr
			const current = transaction.doc.nodeAt(position)
			if (current?.type === node.type) view.dispatch(transform(transaction, position, current))
		}
		const chart = mountChart({
			widthOfContainer: () => chart.dom.parentElement?.clientWidth,
			t, locale, chartMenu,
			set: (attrs) => change((tr, position, current) => tr.setNodeMarkup(position, undefined, { ...current.attrs, ...attrs })),
			removeChart: () => {
				change((tr, position, current) => tr.delete(position, position + current.nodeSize))
				view.focus()
			},
			placement: () => chartPlacement(node.attrs),
			isEditable: () => editor.isEditable
		})
		const resolveSource = () => chartSources(view.state.doc).get(node.attrs.chartSource)
		let source = resolveSource()
		chartBlocks.set(chart.dom, { getPos, attached: false })
		chart.paint(node, null, source)
		const refresh = () => {
			const next = resolveSource()
			if (next === source) return
			chart.paint(node, node, next, source)
			source = next
		}
		editor.on('transaction', refresh)
		return {
			dom: chart.dom,
			update: (next) => {
				if (next.type !== node.type) return false
				const previous = node
				node = next
				const table = resolveSource()
				chart.paint(next, previous, table, source)
				source = table
				return true
			},
			ignoreMutation: (mutation) => mutation.type !== 'selection',
			stopEvent: (event) => Boolean(event.target.closest?.('.notes-chart-settings, .notes-chart-resize')),
			destroy: () => {
				editor.off('transaction', refresh)
				chart.stop()
			}
		}
	}
	return { chartView, tableView, chartMenu }
}
