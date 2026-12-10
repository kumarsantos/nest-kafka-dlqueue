import { Controller, Inject, OnModuleInit } from '@nestjs/common';
import { ClientKafka, EventPattern, Payload } from '@nestjs/microservices';

@Controller()
export class AppController implements OnModuleInit {
  constructor(
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
  ) {}

  async onModuleInit() {
    await this.kafkaClient.connect();
  }

  @EventPattern('user-created')
  handleUserCreated(@Payload() data: any) {
    try {
      console.log('Event Received', data);
      throw new Error('Payment service failed');
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      console.log(errorMessage);
      // dead letter queue
      this.kafkaClient.emit('user_created_dlq', {
        failedData: data,
        error: errorMessage,
        failedAt: new Date(),
      });
    }
  }
  @EventPattern('user_created_dlq')
  handleDLQ(@Payload() data: any) {
    console.log('DLQ EVENT RECEIVED');
    console.log({ data });
  }
}
