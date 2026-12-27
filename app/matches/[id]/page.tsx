import { MatchDetail } from "./match-detail";

type PageProps = {
  params: Promise<{
    id: string;
  }>;
};

export default async function MatchDetailPage({ params }: PageProps) {
  const { id } = await params;
  return <MatchDetail id={id} />;
}
