import { redirect } from "next/navigation";
import { ChatView } from "@/components/chat/chat-view";
import { fetchMe, getToken } from "@/lib/server-api";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const token = await getToken();
  const me = token ? await fetchMe(token) : null;
  if (!me) redirect("/login");

  return (
    <ChatView
          user={{
          id: me.id,
        name: me.name ?? me.email,
        diet: me.diet,
        allergens: me.allergens,
        city: me.city,
        budget: me.defaultBudget,
      }}
    />
  );
}