import { createInterface } from 'node:readline'
import mongoose from 'mongoose'
import { connectDatabase } from '../database.js'
import {
  bootstrapOwnerAccount,
  OwnerBootstrapError,
  recoverOwnerAccount,
} from './ownerBootstrap.js'

async function ask(prompt) {
  const readline = createInterface({
    input: process.stdin,
    output: process.stdout,
  })
  return new Promise((resolve) => {
    readline.question(prompt, (answer) => {
      readline.close()
      resolve(answer.trim())
    })
  })
}

function askForPassword(prompt) {
  const { stdin, stdout } = process
  if (!stdin.isTTY || !stdout.isTTY || typeof stdin.setRawMode !== 'function') {
    throw new OwnerBootstrapError('Run this command in an interactive terminal to enter the password securely.')
  }

  return new Promise((resolve, reject) => {
    let password = ''
    stdout.write(prompt)
    stdin.setRawMode(true)
    stdin.resume()

    function finish(error) {
      stdin.setRawMode(false)
      stdin.off('data', handleInput)
      stdout.write('\n')
      if (error) reject(error)
      else resolve(password)
    }

    function handleInput(buffer) {
      for (const character of buffer.toString()) {
        if (character === '\u0003') {
          finish(new OwnerBootstrapError('Owner setup was canceled.'))
          return
        }
        if (character === '\r' || character === '\n') {
          finish()
          return
        }
        if (character === '\u007f' || character === '\b') {
          password = password.slice(0, -1)
          continue
        }
        if (character >= ' ' && password.length < 129) password += character
      }
    }

    stdin.on('data', handleInput)
  })
}

async function run() {
  const recover = process.argv[2] === '--recover'
  if (process.argv.length > (recover ? 3 : 2)) {
    throw new OwnerBootstrapError('Do not pass credentials as command-line arguments.')
  }

  await connectDatabase()
  if (recover) {
    const currentEmail = await ask('Current owner email: ')
    const newEmail = await ask('New owner email (leave blank to keep current): ')
    const password = await askForPassword('New owner password: ')
    const confirmedPassword = await askForPassword('Confirm new owner password: ')
    if (password !== confirmedPassword) {
      throw new OwnerBootstrapError('The passwords do not match.')
    }
    await recoverOwnerAccount({
      currentEmail,
      newEmail: newEmail || currentEmail,
      password,
    })
    console.info('Owner access recovered. Existing owner sessions have been revoked.')
    return
  }

  if (process.argv[2]) {
    throw new OwnerBootstrapError('Usage: npm run owner:bootstrap [-- --recover]')
  }

  const email = await ask('Owner email: ')
  const name = await ask('Owner name (used only for a new account): ')
  const password = await askForPassword('Owner password: ')
  const confirmedPassword = await askForPassword('Confirm owner password: ')
  if (password !== confirmedPassword) {
    throw new OwnerBootstrapError('The passwords do not match.')
  }
  const result = await bootstrapOwnerAccount({ email, name, password })
  console.info(
    result.action === 'created'
      ? 'Owner account created successfully.'
      : 'Existing account promoted to Owner successfully.',
  )
}

run()
  .catch((error) => {
    console.error('Owner account command failed.', {
      message: error instanceof OwnerBootstrapError
        ? error.message
        : 'Check MongoDB connectivity and backend diagnostics.',
      name: error.name,
      code: error.code,
    })
    process.exitCode = 1
  })
  .finally(() => mongoose.disconnect())
