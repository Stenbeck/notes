import { TableMap } from '@tiptap/pm/tables'

const svgNamespace = 'http://www.w3.org/2000/svg'
const svg = (tag, attributes, ...children) => [`${svgNamespace} ${tag}`, attributes, ...children]
const number = (text) => {
	const value = text.replace('−', '-').replace(/^[+-]?\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?=[.,eE]|$)/, (integer) => integer.replace(/\s/g, ''))
	if (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(value)) return null
	const numeric = Number(value.replace(',', '.'))
	return Number.isFinite(numeric) ? numeric : null
}

export const chartWidth = (value) => Number.isInteger(value) && value >= 25 && value <= 100 ? value : null
export const chartHeight = (value) => Number.isInteger(value) && value >= 84 && value <= 900 ? value : null
export const chartSide = (value) => value === 'left' || value === 'right' ? value : null
export const maxWrappedChartWidth = 75
export const chartSourceId = (value) => typeof value === 'string' && /^[\da-f-]{36}$/i.test(value) ? value : null
export const chartSettings = ({ chartType, chartLabels, chartWidth, chartHeight, chartAlign, chartTextWrap, chartLegend }) => ({
	chartType, chartLabels, chartWidth, chartHeight, chartAlign, chartTextWrap, chartLegend
})

const sourceCache = new WeakMap()
export const chartSources = (document) => {
	if (sourceCache.has(document)) return sourceCache.get(document)
	const sources = new Map()
	document.descendants((node) => {
		if (node.type.name !== 'table' || !node.attrs.chartSource || sources.has(node.attrs.chartSource)) return
		sources.set(node.attrs.chartSource, node)
	})
	sourceCache.set(document, sources)
	return sources
}

export const chartPlacement = (attrs) => {
	const width = chartWidth(attrs.chartWidth)
	const side = width && width < 100 ? chartSide(attrs.chartAlign) : null
	const wrap = Boolean(side) && attrs.chartTextWrap !== false
	return {
		width: wrap ? Math.min(width, maxWrappedChartWidth) : width,
		height: chartHeight(attrs.chartHeight),
		side,
		wrap
	}
}

export const tableChartData = (table, settings = table.attrs) => {
	const { width, height, map } = TableMap.get(table)
	if (width < 2 || height < 2) return null
	const seen = new Set()
	const rows = Array.from({ length: height }, (_, row) => Array.from({ length: width }, (_, column) => {
		const position = map[row * width + column]
		if (!position || seen.has(position)) return ''
		seen.add(position)
		const cell = table.nodeAt(position)
		return cell?.textBetween(0, cell.content.size, ' ').trim() || ''
	}))
	const oriented = settings.chartLabels === 'row'
		? rows[0].map((_, column) => rows.map((row) => row[column]))
		: rows
	const categories = oriented.slice(1)
	const series = oriented[0].slice(1).map((name, index) => ({
		name,
		values: categories.map((row) => number(row[index + 1]))
	})).filter(({ values }) => values.some((value) => value !== null))
	if (!series.length) return null
	const included = categories.map((row, index) => Boolean(row[0]) || series.some(({ values }) => values[index] !== null))
	return {
		labels: categories.filter((_, index) => included[index]).map(([label]) => label),
		series: series.map(({ name, values }) => ({ name, values: values.filter((_, index) => included[index]) }))
	}
}

const tickLabel = (value) => Number(value.toPrecision(4)).toString()
const percent = (part, whole) => `${Number((100 * part / whole).toFixed(4))}%`

export const tableChartPlot = (table, settings = table.attrs) => {
	const data = tableChartData(table, settings)
	if (!data) return null
	const { labels, series } = data
	const kind = settings.chartType
	let magnitude = 0
	for (const { values } of series) {
		for (const value of values) magnitude = Math.max(magnitude, Math.abs(value))
	}
	const unit = 10 ** Math.floor(Math.log10(magnitude)) || magnitude || 1
	let min = 0
	let max = 0
	for (const { values } of series) {
		for (const value of values) {
			min = Math.min(min, value / unit)
			max = Math.max(max, value / unit)
		}
	}
	if (min === max) max = 1
	const interval = (max - min) / 4
	const power = 10 ** Math.floor(Math.log10(interval))
	const tick = [1, 2, 2.5, 5, 10].find((factor) => factor * power >= interval) * power
	const low = Math.floor(min / tick)
	const high = Math.ceil(max / tick)
	const rounded = Number.isFinite(low * tick * unit) && Number.isFinite(high * tick * unit)
	const ticks = rounded ? Array.from({ length: high - low + 1 }, (_, index) => (low + index) * tick) : Array.from({ length: 5 }, (_, index) => min + (max - min) * index / 4)
	min = ticks[0]
	max = ticks.at(-1)
	const width = 424
	const height = 226
	const step = width / labels.length
	const x = (index) => step * (index + 0.5)
	const y = (normalized) => height - ((normalized - min) / (max - min)) * height
	const baseline = y(0)
	const horizontalLine = (className, point) => svg('line', { class: className, x1: 0, x2: width, y1: point, y2: point })
	const grid = ticks.map((normalized) => {
		return horizontalLine('notes-chart-grid', y(normalized))
	})
	const values = ['div', { class: 'notes-chart-y' }, ...ticks.slice().reverse().map((value) => ['span', {}, tickLabel(value * unit)])]
	const skip = Math.max(1, Math.ceil(labels.length / 7))
	const categories = ['div', { class: 'notes-chart-x' }, ...labels.flatMap((label, index) => {
		if (index % skip || !label) return []
		const position = x(index)
		const space = Math.min(step * skip, 2 * Math.min(position, width - position))
		return [['span', { style: `left: ${percent(position, width)}; width: ${percent(space, width)}` }, label]]
	})]
	const seriesClasses = series.map((_, index) => `notes-chart-series notes-chart-series-${index % 5}`)
	const marks = series.map(({ name, values }, seriesIndex) => {
		const dots = []
		const paths = []
		let path = ''
		const barWidth = Math.min(42, step * 0.8 / series.length)
		for (const [index, value] of values.entries()) {
			if (value === null) {
				if (path) paths.push(svg('path', { d: path }))
				path = ''
				continue
			}
			const pointX = x(index)
			const pointY = y(value / unit)
			const title = svg('title', {}, [labels[index], name, value].filter((part) => part !== '').join(' · '))
			if (kind === 'bar') {
				const barX = pointX + (seriesIndex - series.length / 2) * barWidth
				dots.push(svg('rect', { x: barX + barWidth * 0.08, y: Math.min(baseline, pointY), width: barWidth * 0.84, height: Math.max(0.8, Math.abs(baseline - pointY)) }, title))
			} else {
				path += `${path ? 'L' : 'M'}${pointX} ${pointY} `
				dots.push(svg('circle', { cx: pointX, cy: pointY, r: 3 }, title))
			}
		}
		if (path) paths.push(svg('path', { d: path }))
		return svg('g', { class: seriesClasses[seriesIndex] }, ...paths, ...dots)
	})
	const legend = settings.chartLegend !== false && series.length > 1 && series.some(({ name }) => name)
		? ['div', { class: 'notes-chart-legend' }, ...series.flatMap(({ name }, index) => name ? [
			['span', { class: seriesClasses[index] }, name]
		] : [])]
		: null
	return ['div', { class: `notes-chart-plot notes-chart-${kind}` },
		['div', { class: 'notes-chart-axes' },
			values,
			svg('svg', {
				viewBox: `0 0 ${width} ${height}`, width, height, preserveAspectRatio: 'none', role: 'img',
				'aria-label': series.map(({ name }) => name).filter(Boolean).join(' · ')
			}, ...grid, horizontalLine('notes-chart-axis', baseline), ...marks),
			categories
		],
		...(legend ? [legend] : [])
	]
}
