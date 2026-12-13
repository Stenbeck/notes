import { Schema } from 'mongoose'
import { modelOptions } from './options.js'

export const shareVisitSchema = new Schema(
	{
		_id: { type: String, required: true },
		count: { type: Number, required: true }
	},
	modelOptions
)
