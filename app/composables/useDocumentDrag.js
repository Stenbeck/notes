import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { yUndoPluginKey } from '@tiptap/y-tiptap'
import { isMovableDocumentBlock, placeTableChart } from '../../shared/editor/chart-blocks.js'

const documentBlockEnd = (doc, position) => {
	const node = doc.nodeAt(position)
	if (!node) return null
	const end = position + node.nodeSize
	if (node.type.name !== 'heading') return end

	let offset = end
	for (let index = doc.resolve(end).index(); index < doc.childCount; index++) {
		const next = doc.child(index)
		if (next.type.name === 'heading' && next.attrs.level <= node.attrs.level) break
		offset += next.nodeSize
	}
	return offset
}

const cloneBlocks = (view, from, to) => {
	const content = document.createDocumentFragment()
	for (let position = from; position < to; position += view.state.doc.nodeAt(position).nodeSize) {
		const element = view.nodeDOM(position)
		if (element) content.append(element.cloneNode(true))
	}
	return content
}

const setDragPreview = (transfer, view, content) => {
	if (!content.hasChildNodes()) return
	const preview = document.createElement('div')
	preview.className = 'tiptap notes-block-drag-preview'
	preview.setAttribute('aria-hidden', 'true')
	preview.inert = true
	preview.style.width = `${view.dom.getBoundingClientRect().width}px`
	preview.append(content.cloneNode(true))
	document.body.append(preview)
	transfer.setDragImage(preview, 12, 12)
	requestAnimationFrame(() => preview.remove())
}

export const useDocumentDrag = (editor) => {
	const source = shallowRef(null)
	let selectedSection = null
	const clearSelection = () => {
		selectedSection = null
	}
	const updateSelection = (transaction) => {
		if (!selectedSection) return
		// Mark changes keep the same range; structural edits invalidate it.
		if (!transaction.selection.eq(selectedSection.selection) || transaction.mapping.maps.some(map => map.ranges.length)) clearSelection()
	}
	const select = (from, attached) => {
		const current = editor.value
		if (!current?.isEditable || source.value || attached) return
		const { doc, tr } = current.state
		if (!Number.isInteger(from) || from < 0 || from >= doc.content.size) return
		const start = doc.resolve(from)
		const node = start.nodeAfter
		if (start.depth || !isMovableDocumentBlock(node)) return
		const to = documentBlockEnd(doc, from)
		const isSection = to > from + node.nodeSize
		const selection = isSection ? TextSelection.between(doc.resolve(from + 1), doc.resolve(to), -1) : NodeSelection.create(doc, from)
		current.view.dispatch(tr.setSelection(selection))
		selectedSection = isSection ? { from, to, selection } : null
		current.view.focus()
	}
	const deleteSectionSelection = (view, event) => {
		if (!view.editable || !selectedSection || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
			!['Backspace', 'Delete'].includes(event.key) || !view.state.selection.eq(selectedSection.selection)) return false
		const { from, to } = selectedSection
		clearSelection()
		view.dispatch(view.state.tr.delete(from, to).scrollIntoView())
		return true
	}
	const isCurrent = () => !!source.value && editor.value?.isEditable && source.value.doc === editor.value.state.doc
	const canDrop = (position, attachedTable) => isCurrent() && Number.isInteger(position) &&
		(position < source.value.from || position > source.value.to ||
			(position === source.value.from && (source.value.attached || Number.isInteger(attachedTable))))
	const outlinePosition = (position, after) => {
		if (!isCurrent() || !source.value.section) return null
		return after ? documentBlockEnd(source.value.doc, position) : position
	}
	const end = () => {
		source.value = null
	}
	const start = (event, position, attached) => {
		const current = editor.value
		if (!current?.isEditable || !event.dataTransfer) {
			event.preventDefault()
			return
		}
		const { doc } = current.state
		const resolved = doc.resolve(position)
		const node = resolved.nodeAfter
		const legacyChart = attached && node?.type.name === 'table' && node.attrs.chartType
		if (resolved.depth || resolved.textOffset || (!legacyChart && !isMovableDocumentBlock(node))) {
			event.preventDefault()
			return
		}
		event.stopPropagation()
		event.dataTransfer.setData('application/x-notes-document-block', 'move')
		event.dataTransfer.effectAllowed = 'move'
		const to = documentBlockEnd(doc, position)
		const content = legacyChart ? document.createDocumentFragment() : cloneBlocks(current.view, position, to)
		if (legacyChart) content.append(attached.cloneNode(true))
		source.value = { doc, from: position, to, section: node.type.name === 'heading', attached: Boolean(legacyChart) }
		setDragPreview(event.dataTransfer, current.view, content)
	}
	const drop = (position, attachedTable) => {
		if (!canDrop(position, attachedTable)) {
			end()
			return
		}
		const { from, to, doc, attached } = source.value
		const current = editor.value
		const transaction = current.state.tr
		if (attached) placeTableChart(transaction, from, position, doc.nodeAt(from).attrs.chartType)
		else {
			transaction.delete(from, to)
			transaction.insert(transaction.mapping.map(position), doc.slice(from, to).content)
		}
		if (Number.isInteger(attachedTable)) {
			const tablePosition = transaction.mapping.map(attachedTable)
			const table = transaction.doc.nodeAt(tablePosition)
			if (table?.type.name === 'table' && table.attrs.chartType)
				placeTableChart(transaction, tablePosition, transaction.mapping.map(position), table.attrs.chartType)
		}
		const undoManager = yUndoPluginKey.getState(current.state)?.undoManager
		undoManager?.stopCapturing()
		current.view.dispatch(transaction)
		undoManager?.stopCapturing()
		end()
		current.view.focus()
	}
	return { source, canDrop, outlinePosition, start, end, drop, select, updateSelection, clearSelection, deleteSectionSelection }
}
