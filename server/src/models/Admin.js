import mongoose from 'mongoose'
import User from './User.js'

const adminSchema = new mongoose.Schema({})

const Admin = mongoose.models.Admin
  || User.discriminator('Admin', adminSchema, 'admin')

export default Admin
