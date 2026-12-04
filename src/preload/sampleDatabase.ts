import { bindChannel } from './bindChannel';
import { SAMPLE_DATABASE_CHANNEL } from './sampleDatabaseChannel';

interface SampleDatabase {
  /** the path of the user's own copy of the sample database, made on the first call */
  copy(): Promise<string>;
}

export const sampleDatabase: SampleDatabase = {
  copy: bindChannel(SAMPLE_DATABASE_CHANNEL.COPY),
};
