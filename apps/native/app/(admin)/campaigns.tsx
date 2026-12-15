import * as React from "react";
import { Alert, Pressable, View } from "react-native";
import { router } from "expo-router";
import { useAction, useMutation, useQuery } from "convex/react";
import { ArrowLeft, Mail, Send, X } from "lucide-react-native";

import { api } from "@rivercitymd/backend/convex/_generated/api";
import { EmptyState } from "@/components/empty-state";
import { Screen, ScreenHeader } from "@/components/screen";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { THEME } from "@/lib/theme";

export default function AdminCampaignsScreen() {
  const currentUser = useQuery(api.users.getCurrentUser);
  const isAdmin = currentUser?.role === "admin";

  const [tab, setTab] = React.useState<"abandoned" | "campaigns">("abandoned");
  const abandoned = useQuery(
    api.bookingDrafts.listAbandonedForAdmin,
    isAdmin ? {} : "skip",
  );
  const campaigns = useQuery(api.campaigns.listCampaigns, isAdmin ? {} : "skip");

  const sendRecoveryForDraft = useAction(api.campaigns.sendRecoveryForDraft);
  const startMembershipCampaign = useAction(
    api.campaigns.startMembershipCampaign,
  );
  const cancelCampaign = useMutation(api.campaigns.cancelCampaign);

  const [campaignName, setCampaignName] = React.useState("");
  const [onlyEligible, setOnlyEligible] = React.useState(true);
  const [isSending, setIsSending] = React.useState(false);

  const handleStartCampaign = async () => {
    if (!campaignName.trim()) {
      Alert.alert("Missing name", "Enter a campaign name.");
      return;
    }
    setIsSending(true);
    try {
      const res = await startMembershipCampaign({
        name: campaignName.trim(),
        audience: {
          onlyMembershipEligible: onlyEligible,
        },
      });
      setCampaignName("");
      Alert.alert(
        "Campaign started",
        `Queued for ${res.eligible} eligible recipient(s).`,
      );
    } catch (err) {
      Alert.alert(
        "Could not start campaign",
        err instanceof Error ? err.message : "Try again.",
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Screen>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.back()}
        className="flex-row items-center gap-1.5 self-start active:opacity-70"
      >
        <ArrowLeft size={18} color={THEME.light.foreground} />
        <Text className="text-sm font-semibold">More Menu</Text>
      </Pressable>

      <ScreenHeader
        eyebrow="Growth"
        title="Campaigns & Recovery"
        description="Recover abandoned bookings and launch Maintenance Club email campaigns."
      />

      <View className="flex-row rounded-2xl bg-secondary p-1">
        <Pressable
          onPress={() => setTab("abandoned")}
          className={`flex-1 items-center rounded-xl py-2.5 ${
            tab === "abandoned" ? "bg-card shadow-sm" : ""
          }`}
        >
          <Text
            className={`text-xs font-bold ${
              tab === "abandoned" ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            Abandoned ({abandoned?.length ?? 0})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab("campaigns")}
          className={`flex-1 items-center rounded-xl py-2.5 ${
            tab === "campaigns" ? "bg-card shadow-sm" : ""
          }`}
        >
          <Text
            className={`text-xs font-bold ${
              tab === "campaigns" ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            Campaigns ({campaigns?.length ?? 0})
          </Text>
        </Pressable>
      </View>

      {tab === "abandoned" ? (
        abandoned?.length ? (
          <View className="gap-3">
            {abandoned.map((draft: any) => (
              <Card key={draft._id} className="border border-border">
                <CardContent className="gap-2.5 p-4">
                  <View className="flex-row items-start justify-between">
                    <View className="flex-1">
                      <Text className="text-sm font-bold">
                        {draft.name || "Guest"}
                      </Text>
                      <Text className="text-xs text-muted-foreground">
                        {draft.email || draft.phone || "No contact"}
                      </Text>
                    </View>
                    <Badge size="sm" variant="warning" label={draft.status} />
                  </View>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-row items-center justify-center gap-1.5"
                    onPress={() =>
                      void sendRecoveryForDraft({ draftId: draft._id })
                        .then(() =>
                          Alert.alert("Sent", "Recovery email dispatched."),
                        )
                        .catch((e) => Alert.alert("Error", e.message))
                    }
                  >
                    <Send size={13} color={THEME.light.foreground} />
                    <Text className="text-xs font-semibold">
                      Send Recovery Email
                    </Text>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </View>
        ) : (
          <EmptyState
            title="No abandoned bookings"
            description="Unfinished checkout drafts will appear here for follow-up."
          />
        )
      ) : (
        <View className="gap-4">
          <Card className="border border-border">
            <CardContent className="gap-3 p-4">
              <Text className="text-sm font-bold">New Membership Campaign</Text>
              <Input
                label="Campaign Name"
                value={campaignName}
                onChangeText={setCampaignName}
                placeholder="Winter Maintenance Club Offer"
              />
              <View className="flex-row gap-1.5">
                {(
                  [
                    { val: true, label: "Membership Eligible Only" },
                    { val: false, label: "All Abandoned Leads" },
                  ] as const
                ).map((opt) => (
                  <Pressable
                    key={String(opt.val)}
                    onPress={() => setOnlyEligible(opt.val)}
                    className={`rounded-full border px-3 py-1 ${
                      onlyEligible === opt.val
                        ? "border-accent bg-accent/15"
                        : "border-border bg-card"
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        onlyEligible === opt.val
                          ? "text-accent"
                          : "text-muted-foreground"
                      }`}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Button
                onPress={handleStartCampaign}
                disabled={isSending}
                className="flex-row items-center justify-center gap-2"
              >
                <Mail size={15} color="#ffffff" />
                <Text className="font-bold text-primary-foreground">
                  {isSending ? "Starting..." : "Launch Campaign"}
                </Text>
              </Button>
            </CardContent>
          </Card>

          {campaigns?.length ? (
            <View className="gap-2.5">
              {campaigns.map((c: any) => (
                <Card key={c._id} className="border border-border">
                  <CardContent className="gap-2 p-4">
                    <View className="flex-row items-center justify-between">
                      <Text className="flex-1 text-sm font-bold">{c.name}</Text>
                      <Badge size="sm" variant="secondary" label={c.status} />
                    </View>
                    <Text className="text-xs text-muted-foreground">
                      Sent: {c.sentCount ?? 0} / {c.totalRecipients ?? 0}
                    </Text>
                    {c.status === "scheduled" || c.status === "sending" ? (
                      <Button
                        size="sm"
                        variant="destructive"
                        className="flex-row items-center justify-center gap-1.5"
                        onPress={() =>
                          void cancelCampaign({ campaignId: c._id })
                            .then(() =>
                              Alert.alert("Cancelled", "Campaign cancelled."),
                            )
                            .catch((e) => Alert.alert("Error", e.message))
                        }
                      >
                        <X size={13} color="#ffffff" />
                        <Text className="text-xs font-bold text-white">
                          Cancel Campaign
                        </Text>
                      </Button>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </View>
          ) : (
            <EmptyState
              title="No campaigns yet"
              description="Launch a Maintenance Club email campaign above."
            />
          )}
        </View>
      )}
    </Screen>
  );
}
