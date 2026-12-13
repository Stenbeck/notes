import { publicHandler } from '../../../utils/publicHandler.js'
import { jsonBody } from '../../../utils/responseHandler.js'
import { readSession } from '../../../services/auth.js'
import { recordShareVisit } from '../../../services/shares.js'

export default publicHandler(async (event, db) => {
	const { documentId } = await jsonBody(event)
	await recordShareVisit(db, event.context.params.slug, documentId, parseCookies(event), () =>
		readSession(event, { disableRefresh: true })
	)
	return {}
})
