import { Controller, Get, Inject, OnModuleInit } from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';

@Controller()
export class AppController implements OnModuleInit {
  constructor(
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
  ) {}

  onModuleInit() {
    this.kafkaClient.connect();
  }

  @Get('create-user')
  async createUser() {
    const user = {
      id: 1,
      name: 'Santosh KUmar Sah',
      email: 'Ssah5803@gmail.com',
    };
    this.kafkaClient.emit('user-created', user);
    return {
      message: 'User created successfully and event published',
      user,
    };
  }
}
