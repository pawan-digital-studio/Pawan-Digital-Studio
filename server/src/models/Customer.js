import mongoose from 'mongoose'
import User from './User.js'

const customerSchema = new mongoose.Schema({})

const Customer = mongoose.models.Customer
  || User.discriminator('Customer', customerSchema, 'customer')

export default Customer
