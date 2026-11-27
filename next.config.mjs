import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
	turbopack: {
		root: __dirname,
	},
	async headers() {
		return [
			{
				// Senza "attachment" il pannello Safari aperto dalla web app prova a
				// mostrare il binario e resta su una pagina bianca.
				source: '/downloads/:file*.shortcut',
				headers: [
					{ key: 'Content-Type', value: 'application/octet-stream' },
					{ key: 'Content-Disposition', value: 'attachment; filename="Varesina-Expenses.shortcut"' },
				],
			},
		];
	},
};

export default nextConfig;
