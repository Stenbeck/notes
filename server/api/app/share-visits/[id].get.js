import { ownerHandler } from '../../../utils/ownerHandler.js'
import { readShareVisits } from '../../../services/shares.js'

export default ownerHandler((event, db) => readShareVisits(db, event.context.params.id))
