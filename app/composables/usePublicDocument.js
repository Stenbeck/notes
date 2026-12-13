export const usePublicDocument = () => {
	const route = useRoute()
	const router = useRouter()
	const { t, locale, setLocale } = useI18n()
	const linkedDocument = () => typeof route.query.document === 'string' ? route.query.document : null
	const data = ref(null),
		password = ref(''),
		error = ref(''),
		child = ref(linkedDocument())
	const documentHTML = computed(() => {
		if (!data.value?.html) return ''
		const parsed = new DOMParser().parseFromString(data.value.html, 'text/html')
		for (const marker of parsed.querySelectorAll('[data-missing-file]'))
			marker.textContent = `${t('fileMissing')}${marker.textContent ? `: ${marker.textContent}` : ''}`
		return parsed.body.innerHTML
	})
	let active, sequence = 0, visitRecorded = false
	const shareEndpoint = () => `/api/public/${encodeURIComponent(route.params.slug)}`
	const recordVisit = () => {
		if (visitRecorded) return
		visitRecorded = true
		$fetch(`${shareEndpoint()}/visit`, {
			method: 'POST',
			body: { documentId: child.value },
			retry: false,
			keepalive: true
		}).catch(() => {})
	}
	const load = () => {
		const path = shareEndpoint() + (child.value ? '/' + encodeURIComponent(child.value) : '')
		if (active?.path === path) return active.task
		const current = ++sequence
		const task = (async () => {
			try {
				const response = await $fetch(path)
				if (current !== sequence) return
				if (response.success) {
					data.value = response.data
					error.value = ''
					if (!data.value.locked) recordVisit()
				} else error.value = response.error
			} catch (e) {
				if (current !== sequence) return
				error.value = e.data?.error || 'notFound'
				data.value = null
			} finally {
				if (current === sequence) active = null
			}
		})()
		active = { path, task }
		return task
	}
	const selectChild = (id) => {
		child.value = id
		load()
	}
	const followDocumentLink = (event) => {
		if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
		const link = event.target.closest('a[href]')
		if (!link || (link.target && link.target !== '_self')) return
		const url = new URL(link.href)
		if (url.origin !== location.origin || url.pathname !== `/p/${encodeURIComponent(route.params.slug)}`) return
		const id = url.searchParams.get('document')
		if (!id) return
		event.preventDefault()
		if (id === linkedDocument()) selectChild(id)
		router.push(url.pathname + url.search + url.hash)
	}
	const unlock = async () => {
		const current = sequence
		try {
			await $fetch(shareEndpoint(), { method: 'POST', body: { password: password.value } })
			if (current !== sequence) return
			password.value = ''
			sequence++
			active = null
			await load()
		} catch (e) {
			if (current === sequence) error.value = e.data?.error || 'wrongPassword'
		}
	}
	onMounted(load)
	watch(linkedDocument, selectChild)
	onBeforeUnmount(() => {
		sequence++
	})
	return { t, locale, setLocale, data, password, error, child, documentHTML, selectChild, followDocumentLink, unlock }
}
