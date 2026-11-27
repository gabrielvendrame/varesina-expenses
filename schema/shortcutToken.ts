import { z } from 'zod'

export const CreateShortcutTokenSchema = z.object({
    name: z.string().trim().min(1, 'Inserisci un nome').max(40),
})

export type CreateShortcutTokenSchemaType = z.infer<typeof CreateShortcutTokenSchema>
