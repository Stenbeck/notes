import { ownerHandler } from '../../utils/ownerHandler.js'
import { uploadAttachment } from '../../services/operations.js'
import { fail } from '../../utils/publicError.js'

const readAttachment = async (event) => {
	const filenameHeader = getHeader(event, 'x-notes-filename')
	const type = getHeader(event, 'content-type') || ''
	const data = await readRawBody(event, false)
	try {
		if (filenameHeader && data) return { filename: decodeURIComponent(filenameHeader), type, data }
		const form = await new Response(data, { headers: { 'content-type': type } }).formData()
		const file = [...form.values()].find((part) => typeof part !== 'string')
		if (file) {
			const filename = form.get('filename')
			return {
				filename: typeof filename === 'string' && filename.trim() ? filename : file.name,
				type: file.type,
				data: Buffer.from(await file.arrayBuffer())
			}
		}
	} catch {}
	fail('invalidAttachment')
}

export default ownerHandler(async (event, db, actor) => {
	const { documentId, uploadId } = getQuery(event)
	const part = await readAttachment(event)
	const position = getHeader(event, 'x-notes-insert-position')
	if (position !== undefined) part.position = position
	return uploadAttachment(
		db,
		String(documentId || ''),
		part,
		actor,
		uploadId ? String(uploadId) : undefined
	)
})
