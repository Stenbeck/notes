import { getSchema, Node, mergeAttributes } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { Table, TableKit } from '@tiptap/extension-table'
import { TaskList, TaskItem } from '@tiptap/extension-list'
import { chartHeight, chartPlacement, chartSide, chartSourceId, chartSources, chartWidth, tableChartPlot } from './table-chart.js'
import { blockAlign, sideAligned, tableLayout, tableWidth } from './block-layout.js'

export const Attachment = Node.create({
	name: 'attachment',
	group: 'block',
	atom: true,
	addNodeView() { return this.options.fileUI?.createAttachmentView || null },
	addAttributes: () => ({ id: { default: null }, name: { default: 'File' } }),
	parseHTML: () => [{ tag: 'a[data-attachment]' }],
	renderHTML: ({ HTMLAttributes }) => [
		'a',
		mergeAttributes(
			{ 'data-attachment': '', href: `/api/files/${HTMLAttributes.id}` },
			{ 'data-id': HTMLAttributes.id }
		),
		HTMLAttributes.name
	]
})
export const MissingAttachment = Node.create({
	name: 'missingAttachment',
	group: 'block',
	atom: true,
	addNodeView() { return this.options.fileUI?.createMissingView || null },
	addAttributes: () => ({ name: { default: '' } }),
	parseHTML: () => [{ tag: 'div[data-missing-file]' }],
	renderHTML: ({ node }) => ['div', { 'data-missing-file': '', class: 'notes-file-missing' }, node.attrs.name]
})
export const NotesImage = Image.extend({
	// Tiptap's resize view commits drag sizes but does not repaint numeric attribute changes.
	addNodeView() {
		const createView = this.parent?.()
		if (!createView) return null
		return (props) => {
			const view = createView(props)
			const image = view.dom.querySelector('img')
			const wrapper = view.dom.querySelector('[data-resize-wrapper]')
			wrapper.style.width = 'fit-content'
			wrapper.style.maxWidth = '100%'
			const paint = (node) => {
				for (const dimension of ['width', 'height']) {
					const value = Number(node.attrs[dimension])
					if (Number.isFinite(value) && value > 0) {
						image.style[dimension] = dimension === 'height' ? 'auto' : `${value}px`
						image.setAttribute(dimension, String(value))
					} else {
						image.style[dimension] = 'auto'
						image.removeAttribute(dimension)
					}
				}
			}
			const controls = this.options.fileUI?.mount(view, { ...props, element: image })
			const destroy = view.destroy?.bind(view)
			view.destroy = () => {
				controls?.destroy()
				destroy?.()
			}
			const update = view.update.bind(view)
			view.update = (node, ...args) => {
				const accepted = update(node, ...args)
				if (accepted) {
					paint(node)
					controls?.update(node)
				}
				return accepted
			}
			paint(props.node)
			return view
		}
	},
	addAttributes: () => ({
		...Image.config.addAttributes(),
		align: {
			default: 'left',
			parseHTML: (element) => blockAlign(element.getAttribute('data-align')),
			renderHTML: (attributes) => ({ 'data-align': blockAlign(attributes.align) })
		},
		textWrap: {
			default: false,
			parseHTML: (element) => element.hasAttribute('data-wrap-text'),
			renderHTML: ({ align, textWrap }) => sideAligned(align) && textWrap === true ? { 'data-wrap-text': '' } : {}
		}
	})
})
const chartAttributes = () => ({
	chartSource: {
		default: null,
		parseHTML: (element) => chartSourceId(element.getAttribute('data-chart-source')),
		renderHTML: ({ chartSource }) => chartSourceId(chartSource) ? { 'data-chart-source': chartSource } : {}
	},
	chartType: {
		default: null,
		parseHTML: (element) => ['bar', 'line'].find((type) => type === element.getAttribute('data-chart-type')) || null,
		renderHTML: ({ chartType }) => ['bar', 'line'].includes(chartType) ? { 'data-chart-type': chartType } : {}
	},
	chartLabels: {
		default: 'column',
		parseHTML: (element) => element.getAttribute('data-chart-labels') === 'row' ? 'row' : 'column',
		renderHTML: ({ chartType, chartLabels }) => chartType && chartLabels === 'row' ? { 'data-chart-labels': 'row' } : {}
	},
	chartWidth: {
		default: null,
		parseHTML: (element) => chartWidth(Number(element.getAttribute('data-chart-width'))),
		renderHTML: ({ chartType, chartWidth: width }) => chartType && chartWidth(width) ? { 'data-chart-width': width } : {}
	},
	chartHeight: {
		default: null,
		parseHTML: (element) => chartHeight(Number(element.getAttribute('data-chart-height'))),
		renderHTML: ({ chartType, chartHeight: height }) => chartType && chartHeight(height) ? { 'data-chart-height': height } : {}
	},
	chartAlign: {
		default: null,
		parseHTML: (element) => chartSide(element.getAttribute('data-chart-align')),
		renderHTML: ({ chartType, chartAlign }) => chartType && chartSide(chartAlign) ? { 'data-chart-align': chartAlign } : {}
	},
	chartTextWrap: {
		default: null,
		parseHTML: (element) => element.getAttribute('data-chart-wrap') === 'off' ? false : null,
		renderHTML: ({ chartTextWrap }) => chartTextWrap === false ? { 'data-chart-wrap': 'off' } : {}
	},
	chartLegend: {
		default: true,
		parseHTML: (element) => !element.hasAttribute('data-chart-hide-legend'),
		renderHTML: ({ chartType, chartLegend }) => chartType && chartLegend === false ? { 'data-chart-hide-legend': '' } : {}
	}
})

const renderTableChart = (table, settings) => {
	const plot = table && tableChartPlot(table, settings)
	if (!plot) return null
	const { width, height, side, wrap } = chartPlacement(settings)
	const style = [width && `width: ${width}%`, height && `--notes-chart-height: ${height}px`].filter(Boolean).join('; ')
	return ['div', {
		class: 'notes-chart', ...(style ? { style } : {}), ...(side ? { 'data-chart-align': side } : {}),
		...(wrap ? { 'data-wrap-text': '' } : {})
	}, plot]
}

const Chart = Node.create({
	name: 'chart',
	group: 'block',
	atom: true,
	addAttributes: chartAttributes,
	parseHTML: () => [{ tag: 'div[data-notes-chart]' }],
	addNodeView() { return this.options.chartView || null },
	renderHTML({ node, HTMLAttributes }) {
		if (this.options.sources) {
			const table = this.options.sources.get(node.attrs.chartSource)
			return renderTableChart(table, node.attrs) || ['div', {}]
		}
		return ['div', { ...HTMLAttributes, 'data-notes-chart': '' }]
	}
})

const NotesTable = Table.extend({
	addAttributes() {
		return {
			...this.parent?.(),
			showBorders: {
				default: true,
				parseHTML: (element) => !element.hasAttribute('data-borderless'),
				renderHTML: ({ showBorders }) => showBorders === false ? { 'data-borderless': '' } : {}
			},
			align: {
				default: 'left',
				parseHTML: (element) => blockAlign(element.closest('.notes-chart-table')?.getAttribute('data-table-align')),
				rendered: false
			},
			width: {
				default: 100,
				parseHTML: (element) => tableWidth(Number(element.closest('.notes-chart-table')?.getAttribute('data-table-width'))),
				rendered: false
			},
			textWrap: {
				default: false,
				parseHTML: (element) => Boolean(element.closest('.notes-chart-table')?.hasAttribute('data-wrap-text')),
				rendered: false
			},
			...chartAttributes()
		}
	},
	addNodeView() {
		const createView = this.options.createView
		return createView ? (props) => createView(props, this.options.cellMinWidth) : this.parent?.()
	},
	renderHTML(props) {
		const table = this.parent(props)
		const { node } = props
		const chart = this.options.renderChart && ['bar', 'line'].includes(node.attrs.chartType) && renderTableChart(node, node.attrs)
		return ['div', { class: 'notes-chart-table', ...tableLayout(node.attrs) }, table, ...(chart ? [chart] : [])]
	}
})

export const extensions = ({ resizeImages = false, fileUI, chartView, tableView, sources = null, renderChart = false } = {}) => [
	StarterKit.configure({ undoRedo: false, link: { openOnClick: false } }),
	NotesImage.configure({ fileUI, allowBase64: false, resize: resizeImages ? { enabled: true, directions: ['bottom-left', 'bottom-right'], minWidth: 32, minHeight: 24, alwaysPreserveAspectRatio: true } : false }),
	TableKit.configure({ table: false }),
	NotesTable.configure({ resizable: true, renderWrapper: true, createView: tableView, renderChart }),
	Chart.configure({ chartView, sources }),
	TaskList,
	TaskItem.configure({ nested: true }),
	MissingAttachment.configure({ fileUI }),
	Attachment.configure({ fileUI })
]
let documentSchema
export const schema = () => documentSchema ||= getSchema(extensions())

const containsChart = (node) => node.type === 'chart' || node.content?.some(containsChart)
export const documentOutputExtensions = (json) => extensions({
	renderChart: true,
	sources: containsChart(json) ? chartSources(schema().nodeFromJSON(json)) : null
})
