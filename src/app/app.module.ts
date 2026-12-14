import { NgModule, LOCALE_ID, APP_INITIALIZER } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { registerLocaleData, DatePipe } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';

import { MatToolbarModule } from '@angular/material/toolbar';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatMenuModule } from '@angular/material/menu';
import { MatIconModule } from '@angular/material/icon';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { BarraLateraComponent } from './core/layout/barra-lateral/barra-Latera.component';
import { NotFoundComponent } from './core/layout/not-found/not-found.component';
import { BarraSuperiorComponent } from './core/layout/barra-superior/barra-superior.component';
import { NgChartsModule } from 'ng2-charts';
import { MatBadgeModule } from '@angular/material/badge';
import { CoreModule } from './core/core.module';
import { AtendimentoProprioService } from './core/auth/atendimento-proprio.service';


registerLocaleData(localePt);

@NgModule({
  declarations: [AppComponent, BarraLateraComponent, BarraSuperiorComponent, NotFoundComponent],
  imports: [
    BrowserModule,
    BrowserAnimationsModule,
    CoreModule,
    AppRoutingModule,
    MatIconModule,
    MatToolbarModule,
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatMenuModule,
    MatDatepickerModule,
    MatNativeDateModule,
    NgChartsModule,
    MatBadgeModule
  ],
  providers: [
    provideAnimationsAsync(),
    { provide: LOCALE_ID, useValue: 'pt-BR' },
    DatePipe,
    // Gestor que também atende: acompanha a liberação no back (o token não muda sem novo login)
    {
      provide: APP_INITIALIZER,
      useFactory: (atendimento: AtendimentoProprioService) => () => atendimento.iniciar(),
      deps: [AtendimentoProprioService],
      multi: true,
    },
  ],
  bootstrap: [AppComponent],
})
export class AppModule { }
