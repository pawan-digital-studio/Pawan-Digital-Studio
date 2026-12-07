import mongoose from 'mongoose'
import User from './User.js'

const ownerSchema = new mongoose.Schema({})

const Owner = mongoose.models.Owner
  || User.discriminator('Owner', ownerSchema, 'owner')

export default Owner
