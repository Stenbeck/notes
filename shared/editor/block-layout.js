export const blockAlign = (value) => ['left', 'center', 'right'].includes(value) ? value : 'left'
export const sideAligned = (value) => value === 'left' || value === 'right'
export const tableWidth = (value) => Number.isInteger(value) && value >= 25 && value <= 100 ? value : 100

export const tableLayout = (attrs) => {
	const align = blockAlign(attrs.align)
	const width = tableWidth(attrs.width)
	return {
		'data-table-align': align,
		'data-table-width': width,
		'data-wrap-text': width < 100 && sideAligned(align) && attrs.textWrap === true ? '' : null,
		style: width < 100 ? `width: ${width}%;` : null
	}
}
