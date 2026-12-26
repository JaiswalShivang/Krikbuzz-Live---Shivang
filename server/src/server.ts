import "dotenv/config";
import { createServer } from "node:http";
import { loadConfig } from "./config/env.js";
import { createApp } from "./http/createApp.js";
import { BcryptPasswordHasher } from "./infrastructure/BcryptPasswordHasher.js";
import { ConsoleLogger } from "./infrastructure/ConsoleLogger.js";
import { JwtTokenService } from "./infrastructure/JwtTokenService.js";
import { createLlmProvider } from "./infrastructure/llm/createLlmProvider.js";
import { PrismaChatRepository } from "./infrastructure/PrismaChatRepository.js";
import { PrismaDatabase } from "./infrastructure/PrismaDatabase.js";
import { PrismaInningsSummaryRepository } from "./infrastructure/PrismaInningsSummaryRepository.js";
import { PrismaMatchRepository } from "./infrastructure/PrismaMatchRepository.js";
import { PrismaPredictionRepository } from "./infrastructure/PrismaPredictionRepository.js";
import { PrismaUserRepository } from "./infrastructure/PrismaUserRepository.js";
import { RedisBallCache } from "./infrastructure/RedisBallCache.js";
import { RedisChatIdempotencyStore } from "./infrastructure/RedisChatIdempotencyStore.js";
import { RedisLeaderElection } from "./infrastructure/RedisLeaderElection.js";
import { RedisPubSubBus } from "./infrastructure/RedisPubSubBus.js";
import { RedisPushSubscriptionStore } from "./infrastructure/RedisPushSubscriptionStore.js";
import { RedisSlidingWindowRateLimiter } from "./infrastructure/RedisSlidingWindowRateLimiter.js";
import { EdgeTtsSynthesizer } from "./infrastructure/tts/EdgeTtsSynthesizer.js";
import { PingHandler } from "./realtime/handlers/PingHandler.js";
import { SubscribeMatchHandler } from "./realtime/handlers/SubscribeMatchHandler.js";
import { UnsubscribeMatchHandler } from "./realtime/handlers/UnsubscribeMatchHandler.js";
import { WebSocketGateway } from "./realtime/WebSocketGateway.js";
import { WsMessageRouter } from "./realtime/WsMessageRouter.js";
import { AiMatchService } from "./services/AiMatchService.js";
import { AuthService } from "./services/AuthService.js";
import { BallGenerator } from "./services/BallGenerator.js";
import { BallReplayService } from "./services/BallReplayService.js";
import { ChatService } from "./services/ChatService.js";
import { MatchContextBuilder } from "./services/MatchContextBuilder.js";
import { MatchService } from "./services/MatchService.js";
import { MatchSimulationService } from "./services/MatchSimulationService.js";
import { ModerationService } from "./services/ModerationService.js";
import { AiCommentaryObserver } from "./services/observers/AiCommentaryObserver.js";
import { InningsSummaryObserver } from "./services/observers/InningsSummaryObserver.js";
import { OverScoringObserver } from "./services/observers/OverScoringObserver.js";
import { WicketPushObserver } from "./services/observers/WicketPushObserver.js";
import { PredictionService } from "./services/PredictionService.js";
import { PushNotificationService } from "./services/PushNotificationService.js";
import { RuntimeMetrics } from "./services/RuntimeMetrics.js";
import { ScorecardCalculator } from "./services/ScorecardCalculator.js";
import { SeedService } from "./services/SeedService.js";
import { MatchSimulator } from "./simulator/MatchSimulator.js";

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const logger = new ConsoleLogger(config.instanceId);
  const database = new PrismaDatabase(config.databaseUrl, logger);
  const pubSub = new RedisPubSubBus(config.redisUrl, logger);
  const ballCache = new RedisBallCache(
    config.redisUrl,
    config.ballCacheLimit,
    logger,
  );
  const rateLimiter = new RedisSlidingWindowRateLimiter(
    config.redisUrl,
    logger,
  );
  const chatIdempotency = new RedisChatIdempotencyStore(
    config.redisUrl,
    logger,
  );
  const pushSubscriptionStore = new RedisPushSubscriptionStore(
    config.redisUrl,
    logger,
  );
  const leaderElection = config.runSimulator
    ? new RedisLeaderElection(
        config.redisUrl,
        "match:demo:leader",
        config.instanceId,
        logger,
      )
    : null;
  const engSaLeaderElection = config.runSimulator
    ? new RedisLeaderElection(
        config.redisUrl,
        "match:eng-vs-sa:leader",
        config.instanceId,
        logger,
      )
    : null;
  const metrics = new RuntimeMetrics();

  const userRepository = new PrismaUserRepository(database.client);
  const matchRepository = new PrismaMatchRepository(database.client);
  const predictionRepository = new PrismaPredictionRepository(database.client);
  const chatRepository = new PrismaChatRepository(database.client);
  const summaryRepository = new PrismaInningsSummaryRepository(database.client);

  const passwordHasher = new BcryptPasswordHasher();
  const tokenService = new JwtTokenService(config.jwtSecret, config.jwtExpiresIn);
  const llmProvider = createLlmProvider(config, logger);
  const ttsSynthesizer = new EdgeTtsSynthesizer(logger);

  const authService = new AuthService(
    userRepository,
    passwordHasher,
    tokenService,
  );
  const scorecardCalculator = new ScorecardCalculator();
  const ballGenerator = new BallGenerator(scorecardCalculator);
  const contextBuilder = new MatchContextBuilder(scorecardCalculator);
  const ballReplayService = new BallReplayService(
    ballCache,
    matchRepository,
    scorecardCalculator,
    logger,
    metrics,
  );
  const matchService = new MatchService(
    matchRepository,
    scorecardCalculator,
    summaryRepository,
  );
  const predictionService = new PredictionService(
    matchRepository,
    predictionRepository,
    scorecardCalculator,
    pubSub,
    config.instanceId,
    logger,
  );
  const moderationService = new ModerationService(llmProvider);
  const chatService = new ChatService(
    matchRepository,
    chatRepository,
    rateLimiter,
    moderationService,
    pubSub,
    config.instanceId,
    config.chatRateLimitMax,
    config.chatRateLimitWindowMs,
    chatIdempotency,
    metrics,
  );
  const aiService = new AiMatchService(
    matchRepository,
    summaryRepository,
    contextBuilder,
    llmProvider,
    pubSub,
    config.instanceId,
    logger,
    undefined,
    undefined,
    metrics,
  );
  const pushService = new PushNotificationService({
    publicKey: config.vapidPublicKey ?? null,
    privateKey: config.vapidPrivateKey ?? null,
    subject: config.vapidSubject ?? "mailto:admin@krikbuzz.live",
    store: pushSubscriptionStore,
    logger,
  });

  const observers = [
    new OverScoringObserver(predictionService, logger),
    new AiCommentaryObserver(aiService, logger),
    new InningsSummaryObserver(aiService, logger),
    new WicketPushObserver(pushService, logger),
  ];

  const simulationService = new MatchSimulationService(
    matchRepository,
    ballGenerator,
    scorecardCalculator,
    ballCache,
    pubSub,
    config.instanceId,
    logger,
    observers,
  );
  const seedService = new SeedService(
    config,
    userRepository,
    matchRepository,
    passwordHasher,
    logger,
    summaryRepository,
    contextBuilder,
  );

  const wsRouter = new WsMessageRouter()
    .register(new PingHandler())
    .register(new SubscribeMatchHandler())
    .register(new UnsubscribeMatchHandler());

  const gateway = new WebSocketGateway(
    config,
    pubSub,
    ballReplayService,
    wsRouter,
    logger,
  );
  const simulator = config.runSimulator
    ? new MatchSimulator(
        simulationService,
        "demo",
        config.simulatorIntervalMs,
        logger,
        leaderElection ?? undefined,
      )
    : null;
  const engSaSimulator = config.runSimulator
    ? new MatchSimulator(
        simulationService,
        "eng-vs-sa",
        config.simulatorIntervalMs,
        logger,
        engSaLeaderElection ?? undefined,
      )
    : null;

  await database.connect();
  await pubSub.connect();
  await ballCache.connect();
  await rateLimiter.connect();
  await chatIdempotency.connect();
  await pushSubscriptionStore.connect();
  if (leaderElection) {
    await leaderElection.connect();
    await leaderElection.start();
  }
  if (engSaLeaderElection) {
    await engSaLeaderElection.connect();
    await engSaLeaderElection.start();
  }

  if (config.runSeed || config.runSimulator) {
    await seedService.seed();
  }

  const app = createApp({
    config,
    logger,
    authService,
    matchService,
    simulationService,
    predictionService,
    chatService,
    aiService,
    pushService,
    ttsSynthesizer,
    rateLimiter,
    metrics,
    healthDeps: {
      instanceId: config.instanceId,
      checkDatabase: () => database.isHealthy(),
      checkRedis: () => pubSub.isHealthy(),
      isSimulatorLeader: () => leaderElection?.isLeader() ?? false,
      getActiveWsConnections: () => gateway.getConnectedCount(),
      metrics,
    },
  });
  const httpServer = createServer(app);

  await gateway.attach(httpServer);

  await new Promise<void>((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(config.port, "0.0.0.0", () => resolve());
  });

  logger.info("server listening", {
    port: config.port,
    wsPath: config.wsPath,
    runSimulator: config.runSimulator,
    llmProvider: llmProvider.name,
    frontendUrls: config.frontendUrls,
  });

  if (simulator) {
    await simulator.start();
  }
  let engSaStartTimer: NodeJS.Timeout | null = null;
  if (engSaSimulator) {
    engSaStartTimer = setTimeout(() => {
      void engSaSimulator.start();
    }, Math.floor(config.simulatorIntervalMs / 2));
    engSaStartTimer.unref();
  }

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info("graceful shutdown initiated", { signal });

    if (engSaStartTimer) {
      clearTimeout(engSaStartTimer);
      engSaStartTimer = null;
    }
    if (engSaSimulator) {
      await engSaSimulator.stop();
    }
    if (simulator) {
      await simulator.stop();
    }
    if (engSaLeaderElection) {
      await engSaLeaderElection.disconnect();
    }
    if (leaderElection) {
      await leaderElection.disconnect();
    }
    await gateway.close();
    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });
    await chatIdempotency.disconnect();
    await pushSubscriptionStore.disconnect();
    await rateLimiter.disconnect();
    await ballCache.disconnect();
    await pubSub.disconnect();
    await database.disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

bootstrap().catch((err: unknown) => {
  const message = err instanceof Error ? err.stack ?? err.message : String(err);
  console.error(message);
  process.exit(1);
});
