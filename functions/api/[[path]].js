
const API_ORIGIN = 'https://pawan-digital-studio-api.onrender.com'

export async function onRequest({ request }) {
    const incomingUrl = new URL(request.url)

    const backendUrl = new URL(
        `${incomingUrl.pathname}${incomingUrl.search}`,
        API_ORIGIN
    )

    const proxyRequest = new Request(backendUrl, request)

    return fetch(proxyRequest)
}
