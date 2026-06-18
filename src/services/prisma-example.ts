import { RecordSource, RecordType, UserType } from "@prisma/client";
import { prisma } from "./prisma";

export async function getProfileByAuthId(authUserId: string) {
  return prisma.profile.findUnique({
    where: { authUserId: authUserId },
    include: { shopProfile: true },
  });
}

export async function getFinanceRecordsForProfile(
  profileId: string,
  take = 50
) {
  return prisma.financeRecord.findMany({
    where: { userId: profileId },
    orderBy: { happenedAt: "desc" },
    take,
  });
}

export async function createRevenueSaleRecord(input: {
  profileId: string;
  amount: string | number;
  category?: string;
  note?: string | null;
  source?: RecordSource;
}) {
  return prisma.financeRecord.create({
    data: {
      userId: input.profileId,
      recordType: RecordType.revenue,
      source: input.source ?? RecordSource.manual,
      category: input.category ?? "Sale",
      amount: String(input.amount),
      happenedAt: new Date(),
      note: input.note ?? null,
    },
  });
}

export async function getSaleStats(profileId: string) {
  const [revenueAgg, saleCount] = await Promise.all([
    prisma.financeRecord.aggregate({
      where: {
        userId: profileId,
        recordType: RecordType.revenue,
        category: "Sale",
      },
      _sum: { amount: true },
    }),
    prisma.financeRecord.count({
      where: {
        userId: profileId,
        recordType: RecordType.revenue,
        category: "Sale",
      },
    }),
  ]);
  return {
    totalSales: revenueAgg._sum.amount,
    saleCount,
  };
}

export async function createPersonalProfile(
  authUserId: string,
  name: string,
  email: string
) {
  return prisma.profile.create({
    data: {
      authUserId,
      name,
      email,
      userType: UserType.personal,
    },
  });
}

export async function createShopkeeperProfile(
  authUserId: string,
  name: string,
  email: string,
  shopName: string
) {
  return prisma.$transaction(async (tx) => {
    const profile = await tx.profile.create({
      data: {
        authUserId,
        name,
        email,
        userType: UserType.shopkeeper,
      },
    });
    await tx.shopProfile.create({
      data: {
        profileId: profile.id,
        shopName,
      },
    });
    return profile;
  });
}
